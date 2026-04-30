'use strict';
const axios = require('axios');
const yaml = require('js-yaml');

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
    this._baseURL = process.env.PORTAINER_URL.replace(/\/$/, '');
    this._token = process.env.PORTAINER_TOKEN || process.env.PORTAINER_API_KEY;
    this._username = process.env.PORTAINER_USERNAME;
    this._password = process.env.PORTAINER_PASSWORD;

    if (!this._token && !(this._username && this._password)) {
      throw new Error('Portainer auth not configured: set PORTAINER_TOKEN or PORTAINER_USERNAME+PORTAINER_PASSWORD');
    }

    this.client = axios.create({
      baseURL: this._baseURL,
      headers: { Authorization: `Bearer ${this._token || ''}` },
      timeout: 30000,
    });

    // Only eagerly refresh on startup if no static token is configured.
    // If PORTAINER_TOKEN is set, use it directly — avoid unnecessary login
    // attempts that can trigger Portainer's brute-force lockout (especially
    // with nodemon, which restarts the process on every file save).
    this._refreshing = null; // mutex: single in-flight refresh promise

    this._startupRefresh = (!this._token && this._username && this._password)
      ? this._refreshToken().catch(err => console.warn('[portainer] startup token refresh failed:', err.message))
      : Promise.resolve();

    // Proactively refresh every 7.5 hours (token is valid for 8 hours).
    // This prevents all concurrent requests hitting a stale token at once.
    if (!this._token && this._username && this._password) {
      setInterval(
        () => this._refreshToken().catch(err => console.warn('[portainer] scheduled token refresh failed:', err.message)),
        7.5 * 60 * 60 * 1000
      ).unref();
    }

    // Wait for startup refresh before sending any request.
    this.client.interceptors.request.use(async config => {
      await this._startupRefresh;
      return config;
    });

    // On 401, refresh the token and retry once. Limit to 1 retry to avoid
    // rapid re-auth loops that can trigger Portainer's brute-force lockout.
    this.client.interceptors.response.use(
      res => res,
      async error => {
        const config = error.config;
        if (error.response?.status === 401 && this._username && this._password) {
          config._retryCount = (config._retryCount || 0) + 1;
          if (config._retryCount <= 1) {
            await this._refreshToken();
            config.headers['Authorization'] = `Bearer ${this._token}`;
            return this.client.request(config);
          }
        }
        throw error;
      }
    );
  }

  _refreshToken() {
    if (this._refreshing) return this._refreshing;
    this._refreshing = axios.post(`${this._baseURL}/api/auth`, {
      Username: this._username,
      Password: this._password,
    }).then(res => {
      this._token = res.data.jwt;
      this.client.defaults.headers.common['Authorization'] = `Bearer ${this._token}`;
      console.log('[portainer] token refreshed successfully');
    }).finally(() => {
      this._refreshing = null;
    });
    return this._refreshing;
  }

  async findStack(endpointId, stackName) {
    const res = await this.client.get('/api/stacks', { params: { endpointId } });
    const stack = res.data.find(s => s.Name === stackName);
    if (!stack) throw new Error(`Stack "${stackName}" not found on endpoint ${endpointId}`);
    return stack;
  }

  async getStackFile(stackId) {
    const res = await this.client.get(`/api/stacks/${stackId}/file`);
    return res.data.StackFileContent;
  }

  /**
   * Collect compose file metadata and bodies Portainer exposes, plus Swarm config objects for the stack.
   * The public API only returns the entrypoint compose via GET /stacks/:id/file; additional compose paths
   * from inspect appear in `composeFiles` with `content: null`. Swarm configs use label
   * `com.docker.stack.namespace` matching the stack name; on non‑swarm endpoints the list is empty.
   */
  async getStackConfigFiles(stackId) {
    const metaRes = await this.client.get(`/api/stacks/${stackId}`);
    const s = metaRes.data;
    const entryPoint = s.EntryPoint || 'docker-compose.yml';
    const additionalFiles = Array.isArray(s.AdditionalFiles)
      ? s.AdditionalFiles.filter(f => f && f !== entryPoint)
      : [];

    const entryContent = await this.getStackFile(stackId);
    const composeFiles = [
      { path: entryPoint, content: entryContent },
      ...additionalFiles.map(path => ({ path, content: null })),
    ];

    let swarmConfigs = [];
    const endpointId = s.EndpointID;
    const stackName = s.Name;
    if (endpointId != null && stackName) {
      try {
        const filters = JSON.stringify({
          label: [`com.docker.stack.namespace=${stackName}`],
        });
        const { data } = await this.client.get(
          `/api/endpoints/${endpointId}/docker/configs`,
          { params: { filters } }
        );
        const list = Array.isArray(data) ? data : [];
        for (const c of list) {
          const name = c.Spec?.Name;
          const raw = c.Spec?.Data;
          let content = null;
          if (raw) {
            try {
              content = Buffer.from(raw, 'base64').toString('utf8');
            } catch {
              content = null;
            }
          }
          swarmConfigs.push({ id: c.ID, name, content });
        }
      } catch {
        // Not Swarm, or configs API unavailable for this endpoint.
      }
    }

    return {
      stackId: s.Id,
      name: stackName,
      endpointId,
      entryPoint,
      additionalFiles,
      composeFiles,
      swarmConfigs,
    };
  }

  /**
   * Portainer stack env (the name/value list configured in the stack UI for deployment —
   * used for `${VAR}` substitution in the compose file). This is the API `Env` field on the
   * stack resource; it is not the same as `environment:` blocks inside the YAML (see `getStackEnv`).
   */
  async getStackPortainerEnv(stackId) {
    const res = await this.client.get(`/api/stacks/${stackId}`);
    const raw = res.data.Env ?? res.data.env;
    if (!Array.isArray(raw)) return [];
    return raw.map(e => ({
      name: e.name ?? e.Name ?? '',
      value: e.value ?? e.Value ?? '',
    }));
  }

  // Extract all env vars from all services in a compose file into [{name, value}]
  _parseComposeEnv(stackFileContent) {
    const compose = yaml.load(stackFileContent);
    const result = {};
    for (const svc of Object.values(compose.services || {})) {
      const env = svc.environment;
      if (!env) continue;
      if (Array.isArray(env)) {
        for (const entry of env) {
          const idx = entry.indexOf('=');
          if (idx !== -1) result[entry.slice(0, idx)] = entry.slice(idx + 1);
        }
      } else {
        for (const [k, v] of Object.entries(env)) {
          result[k] = v == null ? '' : String(v);
        }
      }
    }
    return Object.entries(result).map(([name, value]) => ({ name, value }));
  }

  // Apply envUpdates to the compose YAML string, returns updated YAML string
  _applyComposeEnvUpdates(stackFileContent, envUpdates) {
    const compose = yaml.load(stackFileContent);
    for (const svc of Object.values(compose.services || {})) {
      const env = svc.environment;
      if (!env) continue;
      if (Array.isArray(env)) {
        for (const key of Object.keys(envUpdates)) {
          const idx = env.findIndex(e => e.startsWith(key + '=') || e === key);
          if (idx !== -1) {
            env[idx] = `${key}=${envUpdates[key]}`;
          }
        }
      } else {
        for (const key of Object.keys(envUpdates)) {
          if (Object.prototype.hasOwnProperty.call(env, key)) {
            env[key] = envUpdates[key];
          }
        }
      }
    }
    return yaml.dump(compose, { lineWidth: -1 });
  }

  // Remove an env var key from all services in the compose YAML, returns updated YAML string
  _deleteComposeEnvKey(stackFileContent, envKey) {
    const compose = yaml.load(stackFileContent);
    for (const svc of Object.values(compose.services || {})) {
      const env = svc.environment;
      if (!env) continue;
      if (Array.isArray(env)) {
        svc.environment = env.filter(e => !e.startsWith(envKey + '=') && e !== envKey);
      } else {
        delete env[envKey];
      }
    }
    return yaml.dump(compose, { lineWidth: -1 });
  }

  /** Compose `services.*.environment` merged from the stack file YAML (not Portainer stack `Env`). */
  async getStackEnv(endpointId, stackName) {
    const stack = await this.findStack(endpointId, stackName);
    const stackFileContent = await this.getStackFile(stack.Id);
    return this._parseComposeEnv(stackFileContent);
  }

  async updateStackEnv(endpointId, stackName, envUpdates, redeploy = false) {
    const stack = await this.findStack(endpointId, stackName);
    const rawContent = await this.getStackFile(stack.Id);
    const updatedContent = Object.keys(envUpdates).length > 0
      ? this._applyComposeEnvUpdates(rawContent, envUpdates)
      : rawContent;
    const params = { endpointId };
    if (redeploy) params.pullImage = true;
    const res = await this.client.put(
      `/api/stacks/${stack.Id}`,
      { stackFileContent: updatedContent, env: stack.Env || [], prune: false },
      { params }
    );
    return res.data;
  }

  async deleteEnvVar(endpointId, stackName, envKey) {
    const stack = await this.findStack(endpointId, stackName);
    const rawContent = await this.getStackFile(stack.Id);
    const updatedContent = this._deleteComposeEnvKey(rawContent, envKey);
    const res = await this.client.put(
      `/api/stacks/${stack.Id}`,
      { stackFileContent: updatedContent, env: stack.Env || [], prune: false },
      { params: { endpointId } }
    );
    return res.data;
  }

  // ── Docker Swarm Service helpers ──────────────────────────────────────────

  async findService(endpointId, serviceName) {
    const res = await this.client.get(
      `/api/endpoints/${endpointId}/docker/services`
    );
    const svc = res.data.find(s => s.Spec?.Name === serviceName);
    if (!svc) throw new Error(`Service "${serviceName}" not found on endpoint ${endpointId}`);
    return svc;
  }

  async inspectService(endpointId, serviceId) {
    const res = await this.client.get(
      `/api/endpoints/${endpointId}/docker/services/${serviceId}`
    );
    return res.data;
  }

  async scaleService(endpointId, serviceName, replicas) {
    const svc = await this.findService(endpointId, serviceName);
    const serviceId = svc.ID;
    const inspected = await this.inspectService(endpointId, serviceId);
    const version = inspected.Version.Index;
    const spec = inspected.Spec;

    spec.Mode = { Replicated: { Replicas: replicas } };

    await this.client.post(
      `/api/endpoints/${endpointId}/docker/services/${serviceId}/update`,
      spec,
      { params: { version } }
    );
  }

  // ── Container helpers ───────────────────────────────────────────────────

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

  async removeContainer(endpointId, containerId) {
    await this.client.delete(
      `/api/endpoints/${endpointId}/docker/containers/${containerId}`,
      { params: { force: true } }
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
