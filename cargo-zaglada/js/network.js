(function () {
  window.Quake = window.Quake || {};

  class NetworkManager {
    constructor(callbacks) {
      this.cb = callbacks;
      this.peer = null;
      this.isHost = false;
      this.connected = false;
      this.roomName = Quake.CONFIG.DEFAULT_ROOM;
      this.scoreLimit = Quake.CONFIG.DEFAULT_SCORE_LIMIT;
      this.mapId = Quake.CONFIG.DEFAULT_MAP;
      this.myId = '';
      this.connections = new Map();
      this.roster = new Map();
    }

    _sanitizeRoom(name) {
      return (name || Quake.CONFIG.DEFAULT_ROOM)
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '-')
        .slice(0, 24);
    }

    _hostPeerId(room) {
      return 'cargo-zaglada-' + this._sanitizeRoom(room);
    }

    disconnect() {
      this.connections.forEach((conn) => {
        try { conn.close(); } catch (e) {}
      });
      this.connections.clear();
      this.roster.clear();
      if (this.peer) {
        try { this.peer.destroy(); } catch (e) {}
        this.peer = null;
      }
      this.connected = false;
      this.isHost = false;
    }

    async hostTurniej(roomName, scoreLimit, mapId, profile) {
      await window.Quake._peerReady;
      if (!window.Peer) {
        this.cb.onStatus('Błąd: Brak biblioteki PeerJS (tryb offline bez sieci).');
        return false;
      }

      this.disconnect();
      this.isHost = true;
      this.roomName = this._sanitizeRoom(roomName);
      this.scoreLimit = scoreLimit;
      this.mapId = mapId || Quake.CONFIG.DEFAULT_MAP;
      const hostId = this._hostPeerId(this.roomName);

      this.cb.onStatus(`Tworzenie pokoju Turnieju "${this.roomName}"...`);

      return new Promise((resolve) => {
        this.peer = new Peer(hostId, {
          config: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' }
            ]
          }
        });

        this.peer.on('open', (id) => {
          this.myId = id;
          this.connected = true;
          this.roster.set(id, {
            id,
            nick: profile.nick,
            color: profile.color,
            score: 0,
            deaths: 0
          });
          this.cb.onStatus(`Host aktywny! Pokój: ${this.roomName} (Limit: ${this.scoreLimit} pkt)`);
          this.cb.onRosterUpdate(Array.from(this.roster.values()), this.scoreLimit, this.mapId);
          resolve(true);
        });

        this.peer.on('connection', (conn) => {
          this._setupConnection(conn);
        });

        this.peer.on('error', (err) => {
          if (err.type === 'unavailable-id') {
            this.cb.onStatus(`Pokój "${this.roomName}" już istnieje! Kliknij DOŁĄCZ DO TURNIEJU.`);
          } else {
            this.cb.onStatus(`Błąd sieci P2P: ${err.type || err.message}`);
          }
          resolve(false);
        });
      });
    }

    async joinTurniej(roomName, profile) {
      await window.Quake._peerReady;
      if (!window.Peer) {
        this.cb.onStatus('Błąd: Brak biblioteki PeerJS (tryb offline bez sieci).');
        return false;
      }

      this.disconnect();
      this.isHost = false;
      this.roomName = this._sanitizeRoom(roomName);
      const hostId = this._hostPeerId(this.roomName);

      this.cb.onStatus(`Łączenie z Turniejem "${this.roomName}"...`);

      return new Promise((resolve) => {
        this.peer = new Peer({
          config: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' }
            ]
          }
        });

        this.peer.on('open', (id) => {
          this.myId = id;
          const conn = this.peer.connect(hostId, { reliable: false });
          this._setupConnection(conn, () => {
            this.connected = true;
            this.roster.set(id, {
              id,
              nick: profile.nick,
              color: profile.color,
              score: 0,
              deaths: 0
            });
            conn.send({
              type: 'hello',
              id,
              nick: profile.nick,
              color: profile.color
            });
            this.cb.onStatus(`Połączono z Turniejem "${this.roomName}"!`);
            resolve(true);
          });
        });

        this.peer.on('error', (err) => {
          this.cb.onStatus(`Nie udało się dołączyć (${err.type || err.message}). Upewnij się, że Host założył pokój.`);
          resolve(false);
        });
      });
    }

    _setupConnection(conn, onOpenCb) {
      conn.on('open', () => {
        this.connections.set(conn.peer, conn);
        if (onOpenCb) onOpenCb();
      });

      conn.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        this._handleMessage(conn.peer, msg);
      });

      conn.on('close', () => {
        this.connections.delete(conn.peer);
        if (this.isHost) {
          const left = this.roster.get(conn.peer);
          this.roster.delete(conn.peer);
          this._broadcastRoster();
          if (left) this.cb.onFeed(`${left.nick} opuścił Turniej.`);
        }
        this.cb.onPeerLeave(conn.peer);
      });
    }

    _handleMessage(fromPeer, msg) {
      if (this.isHost) {
        if (msg.type === 'hello') {
          this.roster.set(msg.id, {
            id: msg.id,
            nick: msg.nick,
            color: msg.color,
            score: 0,
            deaths: 0
          });
          this.cb.onFeed(`${msg.nick} dołączył do Turnieju!`);
          this._broadcastRoster();
          return;
        }

        if (msg.type === 'elim') {
          this._recordElimination(msg.killerId, msg.victimId);
          return;
        }

        this.connections.forEach((c, pid) => {
          if (pid !== fromPeer && c.open) {
            c.send(msg);
          }
        });
      }

      if (msg.type === 'roster') {
        this.scoreLimit = msg.scoreLimit || this.scoreLimit;
        if (msg.mapId) this.mapId = msg.mapId;
        this.roster.clear();
        for (const entry of msg.players) {
          this.roster.set(entry.id, entry);
        }
        this.cb.onRosterUpdate(msg.players, this.scoreLimit, this.mapId);
      } else if (msg.type === 'state') {
        this.cb.onRemoteState(msg);
      } else if (msg.type === 'shoot') {
        this.cb.onRemoteShoot(msg);
      } else if (msg.type === 'hit') {
        if (msg.targetId === this.myId) {
          this.cb.onLocalDamaged(msg.damage, msg.attackerId);
        }
      } else if (msg.type === 'barrel') {
        this.cb.onBarrelExplode(msg.index);
      } else if (msg.type === 'feed') {
        this.cb.onFeed(msg.text);
      } else if (msg.type === 'victory') {
        this.cb.onVictory(msg.winnerNick, msg.score);
      } else if (msg.type === 'rematch') {
        this.cb.onRematch();
      }
    }

    _recordElimination(killerId, victimId) {
      if (!this.isHost) return;
      const killer = this.roster.get(killerId);
      const victim = this.roster.get(victimId);

      if (killer && killerId !== victimId) {
        killer.score += 1;
      } else if (killer && killerId === victimId) {
        killer.score = Math.max(0, killer.score - 1);
      }
      if (victim) {
        victim.deaths += 1;
      }

      const text = killer && victim
        ? (killerId === victimId
            ? `${victim.nick} spadł w otchłań lub wysadził się (-1 pkt)`
            : `${killer.nick} zdobywa Punkt na ${victim.nick}!`)
        : 'Punkt zdobyty!';

      this.cb.onFeed(text);
      this.broadcast({ type: 'feed', text });
      this._broadcastRoster();

      if (killer && killer.score >= this.scoreLimit) {
        this.broadcast({ type: 'victory', winnerNick: killer.nick, score: killer.score });
        this.cb.onVictory(killer.nick, killer.score);
      }
    }

    _broadcastRoster() {
      const players = Array.from(this.roster.values());
      this.broadcast({
        type: 'roster',
        players,
        scoreLimit: this.scoreLimit,
        mapId: this.mapId
      });
      this.cb.onRosterUpdate(players, this.scoreLimit, this.mapId);
    }

    reportElimination(killerId, victimId) {
      if (!this.connected) return;
      if (this.isHost) {
        this._recordElimination(killerId, victimId);
      } else {
        this.broadcast({ type: 'elim', killerId, victimId });
      }
    }

    startRematch() {
      if (!this.isHost) return;
      this.roster.forEach((p) => {
        p.score = 0;
        p.deaths = 0;
      });
      this._broadcastRoster();
      this.broadcast({ type: 'rematch' });
      this.cb.onRematch();
    }

    broadcast(payload) {
      if (!this.connected) return;
      this.connections.forEach((conn) => {
        if (conn.open) conn.send(payload);
      });
    }
  }

  Quake.NetworkManager = NetworkManager;
})();
