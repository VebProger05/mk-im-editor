export class ModelManager {
  constructor(onAccessChange) {
    this.token = null;
    this.unloading = null;
    this.eventKey = 'mk-im-classroom-access';
    this.channel = null;
    try {
      this.channel = new BroadcastChannel(this.eventKey);
      this.channel.onmessage = event => onAccessChange?.(event.data);
    } catch {
      window.addEventListener('storage', event => {
        if (event.key === this.eventKey && event.newValue) onAccessChange?.(event.newValue.split('|')[0]);
      });
    }
    window.addEventListener('pageshow', event => { if (event.persisted) onAccessChange?.(); });
  }

  broadcast(change) {
    try {
      if (this.channel) this.channel.postMessage(change);
      else localStorage.setItem(this.eventKey, change + '|' + crypto.getRandomValues(new Uint32Array(2)).join('-'));
    } catch { /* The server has already applied the change to this profile. */ }
  }

  async read(path, signal) {
    const response = await fetch(path, {signal, cache: 'no-store'});
    if (!response.ok) throw new Error('Нет связи с локальным редактором. Проверьте, открыт ли start.bat или start.sh.');
    return response.json();
  }

  async request(path, body, signal) {
    if (path === '/api/generate' && this.unloading) await this.unloading;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!this.token) this.token = (await this.read('/api/session', signal)).token;
      const response = await fetch(path, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Mk-Im-Token': this.token},
        body: JSON.stringify(body),
        signal,
      });
      if (response.ok) {
        if (path === '/api/learning/teacher') this.broadcast('grant');
        if (path === '/api/learning/reset') this.broadcast('reset');
        return response;
      }
      const details = await response.json().catch(() => null);
      if (!attempt && details?.code === 'session_expired') {
        this.token = null;
        continue;
      }
      const error = new Error(details?.error || 'Локальный сервер недоступен (' + response.status + ').');
      error.code = details?.code;
      throw error;
    }
  }

  installationURL(mode) {
    return new URL('models.html?mode=' + encodeURIComponent(mode), location.href).href;
  }

  async inspect() {
    if (this.unloading) await this.unloading;
    return this.read('/api/status');
  }

  unload() {
    if (!this.unloading) {
      this.unloading = this.request('/api/unload', {}).finally(() => { this.unloading = null; });
    }
    return this.unloading;
  }
}
