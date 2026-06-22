'use strict';
const { Kafka } = require('kafkajs');

const TOPIC_DELETE_TIMEOUT_MS = 120000;
const TOPIC_DELETE_POLL_INTERVAL_MS = 2000;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForTopicsDeletion(admin, topicsToDelete, timeoutMs = TOPIC_DELETE_TIMEOUT_MS) {
  if (!topicsToDelete.length) return;

  const deadline = Date.now() + timeoutMs;
  const targetTopics = new Set(topicsToDelete);
  let remaining = topicsToDelete;

  while (Date.now() < deadline) {
    const currentTopics = await admin.listTopics();
    remaining = currentTopics.filter(topic => targetTopics.has(topic));
    if (remaining.length === 0) return;

    try {
      await admin.deleteTopics({ topics: remaining, timeout: 30000 });
    } catch {
      // Topic may already be gone or deletion already in flight; keep polling.
    }

    await sleep(TOPIC_DELETE_POLL_INTERVAL_MS);
  }

  throw new Error(
    `Timed out waiting for Kafka to delete topic${remaining.length === 1 ? '' : 's'}: ${remaining.join(', ')}`
  );
}

async function deleteKafkaStreamsTopics(bootstrapServers, appIdPrefix) {
  const kafka = new Kafka({
    clientId: 'dashboard-admin',
    brokers: bootstrapServers.split(',').map(b => b.trim()),
    retry: { retries: 3 },
  });
  const admin = kafka.admin();
  await admin.connect();
  try {
    const topics = await admin.listTopics();
    const toDelete = topics.filter(t =>
      t.startsWith(appIdPrefix) || t.includes(`-${appIdPrefix}-`)
    );
    if (toDelete.length > 0) {
      await admin.deleteTopics({ topics: toDelete, timeout: 30000 });
      await waitForTopicsDeletion(admin, toDelete);
      await sleep(5000);
      await admin.deleteTopics({ topics: toDelete, timeout: 30000 });
    }
    return toDelete;
  } finally {
    await admin.disconnect();
  }
}

async function listTopics(bootstrapServers) {
  const kafka = new Kafka({
    clientId: 'dashboard-admin',
    brokers: bootstrapServers.split(',').map(b => b.trim()),
    retry: { retries: 3 },
  });
  const admin = kafka.admin();
  await admin.connect();
  try {
    return await admin.listTopics();
  } finally {
    await admin.disconnect();
  }
}

async function deleteTopicsByPrefix(bootstrapServers, prefix) {
  const kafka = new Kafka({
    clientId: 'dashboard-admin',
    brokers: bootstrapServers.split(',').map(b => b.trim()),
    retry: { retries: 3 },
  });
  const admin = kafka.admin();
  await admin.connect();
  try {
    const topics = await admin.listTopics();
    const toDelete = topics.filter(t => t.startsWith(prefix));
    if (toDelete.length > 0) {
      await admin.deleteTopics({ topics: toDelete, timeout: 30000 });
      await waitForTopicsDeletion(admin, toDelete);
      await sleep(5000);
      // await admin.deleteTopics({ topics: toDelete, timeout: 30000 });
    }
    return toDelete;
  } catch (error) {
    const topics = await admin.listTopics();
    const toDelete = topics.filter(t => t.startsWith(prefix));
    if (toDelete.length < 0) {
      return await deleteTopicsByPrefix(bootstrapServers, prefix);
    }
    return [];
  } finally {
    await admin.disconnect();
  }
}

module.exports = { deleteKafkaStreamsTopics, deleteTopicsByPrefix, listTopics };
