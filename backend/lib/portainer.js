'use strict';
const axios = require('axios');

function stripDockerLogs(buffer) {
  const lines = [];
  let offset = 0;
  while (offset < buffer.length) {
    if (offset + 8 > buffer.length) break;
    const streamType = buffer[offset]; // 1=stdout, 2=stderr
    const size = buffer.readUInt32BE(offset + 4);
    offset += 8;
    if (size === 0) continue;
    if (offset + size > buffer.length) break;
    const chunk = buffer.slice(offset, offset + size).toString('utf8');
    chunk.split('\n').forEach(l => { if (l.trim()) lines.push(l); });
    offset += size;
  }
  return lines;
}

class PortainerClient {
  constructor() {
    if (!process.env.PORTAINER_URL) throw new Error('PORTAINER_URL not set');
    const token = process.env.PORTAINER_TOKEN || process.env.PORTAINER_API_KEY;
    if (!token) throw new Error('PORTAINER_TOKEN not set (or legacy PORTAINER_API_KEY)');
    this.client = axios.create({
      baseURL: process.env.PORTAINER_URL.replace(/\/$/, ''),
      headers: { Authorization: `Bearer ${token}` },
      timeout: 30000,
    });
  }

  async findStack(endpointId, stackName) {
    const res = await this.client.get('/api/stacks', { params: { endpointId } });
    const stack = res.data.find(s => s.Name === stackName);
    if (!stack) throw new Error(`Stack "${stackName}" not found on endpoint ${endpointId}`);
    return stack;
  }

  async getStackEnv(endpointId, stackName) {
    const stack = await this.findStack(endpointId, stackName);
    return stack.Env || [];
  }

  async getStackFile(stackId) {
    const res = await this.client.get(`/api/stacks/${stackId}/file`);
    return res.data.StackFileContent;
  }

  async updateStackEnv(endpointId, stackName, envUpdates, redeploy = false) {
    const stack = await this.findStack(endpointId, stackName);
    const { Id: stackId, Env: currentEnv = [] } = stack;
    const envMap = Object.fromEntries(currentEnv.map(({ name, value }) => [name, value]));
    Object.assign(envMap, envUpdates);
    const newEnv = Object.entries(envMap).map(([name, value]) => ({ name, value }));
    const stackFileContent = await this.getStackFile(stackId);
    const params = { endpointId };
    if (redeploy) params.pullImage = true;
    const res = await this.client.put(
      `/api/stacks/${stackId}`,
      { stackFileContent, env: newEnv, prune: false },
      { params }
    );
    return res.data;
  }

  async deleteEnvVar(endpointId, stackName, envKey) {
    const stack = await this.findStack(endpointId, stackName);
    const { Id: stackId, Env: currentEnv = [] } = stack;
    const newEnv = currentEnv.filter(e => e.name !== envKey);
    const stackFileContent = await this.getStackFile(stackId);
    const res = await this.client.put(
      `/api/stacks/${stackId}`,
      { stackFileContent, env: newEnv, prune: false },
      { params: { endpointId } }
    );
    return res.data;
  }

  async findContainer(endpointId, containerName) {
    const filters = JSON.stringify({ name: [`/${containerName}`] });
    try {
      const res = await this.client.get(
        `/api/endpoints/${endpointId}/docker/containers/json`,
        { params: { all: true, filters } }
      );
      return res.data?.[0] || null;
    } catch {
      return null;
    }
  }

  async stopContainer(endpointId, containerId) {
    try {
      await this.client.post(
        `/api/endpoints/${endpointId}/docker/containers/${containerId}/stop`
      );
    } catch (e) {
      if (e.response?.status !== 304) throw e;
    }
  }

  async restartContainer(endpointId, containerId) {
    await this.client.post(
      `/api/endpoints/${endpointId}/docker/containers/${containerId}/restart`
    );
  }

  async getContainerLogs(endpointId, containerId, { tail = 100, since = 0 } = {}) {
    const res = await this.client.get(
      `/api/endpoints/${endpointId}/docker/containers/${containerId}/logs`,
      {
        params: { stdout: 1, stderr: 1, timestamps: 0, follow: 0, tail, since },
        responseType: 'arraybuffer',
      }
    );
    return stripDockerLogs(Buffer.from(res.data));
  }

  async getContainerStatus(endpointId, containerName) {
    const container = await this.findContainer(endpointId, containerName);
    if (!container) return { name: containerName, state: 'unknown', status: 'Not found' };
    return {
      name: containerName,
      state: (container.State || 'unknown').toLowerCase(),
      status: container.Status || '',
      id: container.Id,
    };
  }
}

let _instance = null;
module.exports = {
  get: () => {
    if (!_instance) _instance = new PortainerClient();
    return _instance;
  },
  stripDockerLogs,
};
