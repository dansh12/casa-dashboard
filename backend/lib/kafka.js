'use strict';
const { Kafka } = require('kafkajs');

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
    }
    return toDelete;
  } finally {
    await admin.disconnect();
  }
}

module.exports = { deleteKafkaStreamsTopics, deleteTopicsByPrefix, listTopics };
