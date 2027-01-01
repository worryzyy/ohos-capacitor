import { BridgeHandshakePayload } from './BridgeProtocol';

/**
 * Generates the Capacitor 8 compliant `native-bridge.js` bootstrap script injected at `documentStart`.
 *
 * Security properties:
 * - Main-frame + origin self-check: refuses to initialize inside iframes (`win !== win.top`) or
 *   on any origin outside `BOOT.authorizedOrigins`.
 * - Nonce-authenticated MessagePort handshake: validates `event.data === BOOT.portHandshakeToken`,
 *   `event.source === win || event.source === null`, and `event.origin` against `authorizedOrigins`
 *   so untrusted iframes can never hijack `nativePort`.
 * - Zero JS eval injection: structured JSON replies & events only over `MessagePort`.
 * - Full Capacitor 8 compatibility: `getPlatform()`, `isNativePlatform()`, `getServerUrl()`,
 *   `Exception`, `convertFileSrc()`, `nativePromise()`, `nativeCallback()`, `addListener()` /
 *   `removeListener()` (invoking native keepAlive callbacks!), and `rtype: 'none' | 'promise' | 'callback'`.
 */
export class NativeBridgeScript {
  static build(handshake: BridgeHandshakePayload): string {
    const configJson: string = JSON.stringify(handshake)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');

    return `(function(win) {
  if (win.__ohosCapacitorInitialized) { return; }

  // Strict Capacitor 8 main-frame & origin self-check
  try {
    if (win.top && win !== win.top) { return; }
  } catch (e) {
    return;
  }

  var BOOT = ${configJson};
  var allowedOrigins = BOOT.authorizedOrigins || [BOOT.localUrl];
  var currentOrigin = '';
  try {
    if (win.location && win.location.origin && win.location.origin !== 'null') {
      currentOrigin = String(win.location.origin).toLowerCase();
    } else if (win.location && win.location.protocol && win.location.host) {
      currentOrigin = (String(win.location.protocol) + '//' + String(win.location.host)).toLowerCase();
    }
  } catch (e) {
    currentOrigin = '';
  }

  function isOriginAllowed(originStr) {
    if (!originStr) { return false; }
    var norm = String(originStr).toLowerCase();
    for (var i = 0; i < allowedOrigins.length; i++) {
      if (String(allowedOrigins[i]).toLowerCase() === norm) { return true; }
    }
    return false;
  }

  if (currentOrigin && !isOriginAllowed(currentOrigin)) {
    return;
  }

  win.__ohosCapacitorInitialized = true;

  var cap = win.Capacitor || {};
  var callbacks = Object.create(null);
  var pluginListeners = Object.create(null);
  var pendingQueue = [];
  var nativePort = null;
  // Randomized initial callback sequence (matches upstream Capacitor to avoid cross-navigation collisions)
  var callbackSeq = Math.floor(Math.random() * 134217728);

  function CapacitorException(message, code, data) {
    var err = new Error(message || 'Unknown native error');
    err.name = 'CapacitorException';
    if (code !== undefined) { err.code = code; }
    if (data !== undefined) { err.data = data; }
    return err;
  }

  function nextCallbackId() {
    callbackSeq += 1;
    return String(callbackSeq);
  }

  function postToNative(envelope) {
    var payload = JSON.stringify(envelope);
    if (nativePort) {
      nativePort.postMessage(payload);
    } else {
      pendingQueue.push(payload);
    }
  }

  function flushQueue() {
    if (!nativePort || pendingQueue.length === 0) { return; }
    var items = pendingQueue.splice(0, pendingQueue.length);
    for (var i = 0; i < items.length; i++) {
      nativePort.postMessage(items[i]);
    }
  }

  function dispatchReply(msg) {
    var cb = callbacks[msg.callbackId];
    if (!cb) { return; }
    if (!msg.save) {
      delete callbacks[msg.callbackId];
    }
    if (msg.success) {
      if (cb.resolve) {
        cb.resolve(msg.data !== undefined ? msg.data : {});
      }
    } else {
      var errObj = msg.error || { message: 'Unknown native error' };
      var err = CapacitorException(errObj.message, errObj.code, errObj.data);
      if (cb.reject) {
        cb.reject(err);
      } else if (cb.resolve) {
        cb.resolve(null, err);
      }
    }
  }

  function dispatchEvent(msg) {
    var data = msg.data !== undefined ? msg.data : {};
    // Automatically synchronize HarmonyOS avoid-area CSS variables (zero runJavaScript eval!)
    if (msg.target === 'window' && msg.eventName === 'ohosSafeAreaChange' && win.document && win.document.documentElement && win.document.documentElement.style) {
      var st = win.document.documentElement.style;
      if (typeof data.top === 'number') { st.setProperty('--native-safe-top', data.top + 'px'); }
      if (typeof data.right === 'number') { st.setProperty('--native-safe-right', data.right + 'px'); }
      if (typeof data.bottom === 'number') { st.setProperty('--native-safe-bottom', data.bottom + 'px'); }
      if (typeof data.left === 'number') { st.setProperty('--native-safe-left', data.left + 'px'); }
    }
    if (msg.target === 'plugin' && msg.pluginId) {
      var map = pluginListeners[msg.pluginId];
      var list = map && map[msg.eventName];
      if (list) {
        var copy = list.slice();
        for (var i = 0; i < copy.length; i++) {
          try { copy[i].fn(data); } catch (e) { console.error('[OhosCapacitor] listener error', e); }
        }
      }
      return;
    }
    var targetObj = msg.target === 'document' ? win.document : win;
    if (targetObj && typeof targetObj.dispatchEvent === 'function') {
      var ev;
      try {
        ev = new CustomEvent(msg.eventName, { detail: data });
      } catch (e) {
        if (win.document && typeof win.document.createEvent === 'function') {
          ev = win.document.createEvent('CustomEvent');
          ev.initCustomEvent(msg.eventName, false, false, data);
        } else {
          ev = { type: msg.eventName, detail: data };
        }
      }
      targetObj.dispatchEvent(ev);
    }
  }

  function onPortMessage(event) {
    var raw = event && event.data;
    if (typeof raw !== 'string') { return; }
    var msg;
    try { msg = JSON.parse(raw); } catch (e) { return; }
    if (!msg || typeof msg !== 'object') { return; }
    if (msg.type === 'reply') {
      dispatchReply(msg);
    } else if (msg.type === 'event') {
      dispatchEvent(msg);
    }
  }

  // Receive the nonce-authenticated, origin-bound MessagePort transferred by ArkTS WebviewController.postMessage()
  win.addEventListener('message', function(event) {
    if (!event || !BOOT.portHandshakeToken || event.data !== BOOT.portHandshakeToken) { return; }
    // Reject messages posted from child iframes or other windows
    if (event.source !== null && event.source !== undefined && event.source !== win) { return; }
    // When origin is present and non-empty, enforce authorized origin match
    if (event.origin && event.origin !== 'null' && !isOriginAllowed(event.origin)) { return; }
    if (event.ports && event.ports.length > 0) {
      if (nativePort) {
        try { nativePort.close(); } catch (e) {}
      }
      nativePort = event.ports[0];
      nativePort.onmessage = onPortMessage;
      if (typeof nativePort.start === 'function') {
        nativePort.start();
      }
      flushQueue();
    }
  });

  var effectiveServerUrl = (BOOT.serverUrl && BOOT.serverUrl.length > 0) ? BOOT.serverUrl : BOOT.localUrl;

  cap.platform = BOOT.platform || 'ohos';
  cap.isNative = true;
  cap.isLoggingEnabled = BOOT.isLoggingEnabled === true;
  cap.PluginHeaders = BOOT.pluginHeaders || [];
  cap.Plugins = cap.Plugins || {};
  cap.Exception = CapacitorException;

  cap.getPlatform = function() { return cap.platform; };
  cap.isNativePlatform = function() { return true; };
  cap.getServerUrl = function() { return effectiveServerUrl; };
  cap.isPluginAvailable = function(name) {
    for (var i = 0; i < cap.PluginHeaders.length; i++) {
      if (cap.PluginHeaders[i].name === name) { return true; }
    }
    return Boolean(cap.Plugins && Object.prototype.hasOwnProperty.call(cap.Plugins, name));
  };

  function encodePathSegments(plainPath) {
    var parts = plainPath.split('/');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      out.push(encodeURIComponent(parts[i]));
    }
    return out.join('/');
  }

  cap.convertFileSrc = function(filePath) {
    if (!filePath) { return filePath; }
    var base = cap.getServerUrl().replace(/\\/+$/, '');
    if (filePath.indexOf('/') === 0) {
      return base + '/_capacitor_file_' + encodePathSegments(filePath);
    }
    if (filePath.indexOf('file://') === 0) {
      var after = filePath.substring(7);
      var normalizedPath = after;
      if (after.indexOf('/') === 0) {
        normalizedPath = '/' + after.replace(/^\\/+/, '');
      } else {
        var slashIdx = after.indexOf('/');
        normalizedPath = slashIdx >= 0 ? after.substring(slashIdx) : ('/' + after);
      }
      var decodedPath = normalizedPath;
      try { decodedPath = decodeURIComponent(normalizedPath); } catch (_) {}
      return base + '/_capacitor_file_' + encodePathSegments(decodedPath);
    }
    return filePath;
  };

  cap.nativeCallback = function(pluginName, methodName, options, callback) {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }
    var cbId = nextCallbackId();
    if (typeof callback === 'function') {
      callbacks[cbId] = {
        resolve: function(data, err) { callback(data, err); },
        reject: function(err) { callback(null, err); }
      };
    }
    postToNative({
      type: 'call',
      callbackId: cbId,
      pluginId: pluginName,
      methodName: methodName,
      options: options || {}
    });
    return cbId;
  };

  cap.nativePromise = function(pluginName, methodName, options) {
    return new Promise(function(resolve, reject) {
      var cbId = nextCallbackId();
      callbacks[cbId] = { resolve: resolve, reject: reject };
      postToNative({
        type: 'call',
        callbackId: cbId,
        pluginId: pluginName,
        methodName: methodName,
        options: options || {}
      });
    });
  };

  cap.addListener = function(pluginName, eventName, listenerFunc) {
    var cbId = cap.nativeCallback(pluginName, 'addListener', { eventName: eventName }, function(data, err) {
      if (!err && typeof listenerFunc === 'function') {
        listenerFunc(data);
      }
    });
    if (!pluginListeners[pluginName]) { pluginListeners[pluginName] = Object.create(null); }
    if (!pluginListeners[pluginName][eventName]) { pluginListeners[pluginName][eventName] = []; }
    var entry = { callbackId: cbId, fn: listenerFunc };
    pluginListeners[pluginName][eventName].push(entry);

    return Promise.resolve({
      remove: function() {
        return cap.removeListener(pluginName, cbId, eventName, listenerFunc);
      }
    });
  };

  cap.removeListener = function(pluginName, callbackId, eventName, listenerFunc) {
    delete callbacks[callbackId];
    var map = pluginListeners[pluginName];
    var arr = map && map[eventName];
    if (arr) {
      for (var i = arr.length - 1; i >= 0; i--) {
        if (arr[i].callbackId === callbackId || (listenerFunc && arr[i].fn === listenerFunc)) {
          arr.splice(i, 1);
        }
      }
    }
    return cap.nativePromise(pluginName, 'removeListener', {
      eventName: eventName,
      callbackId: callbackId
    });
  };

  cap.fromNative = function(result) {
    dispatchReply({
      type: 'reply',
      callbackId: result.callbackId,
      pluginId: result.pluginId,
      methodName: result.methodName,
      success: result.success,
      save: result.save,
      data: result.data,
      error: result.error
    });
  };

  cap.triggerEvent = function(eventName, target, data) {
    dispatchEvent({
      type: 'event',
      target: target === 'document' ? 'document' : 'window',
      eventName: eventName,
      data: data
    });
  };

  function createPluginProxy(header) {
    var proxy = (Object.prototype.hasOwnProperty.call(cap.Plugins, header.name) && cap.Plugins[header.name]) || {};
    var methods = header.methods || [];
    for (var i = 0; i < methods.length; i++) {
      (function(m) {
        if (m.rtype === 'callback') {
          proxy[m.name] = function(options, cb) {
            return cap.nativeCallback(header.name, m.name, options, cb);
          };
        } else if (m.rtype === 'none') {
          proxy[m.name] = function(options) {
            postToNative({
              type: 'call',
              callbackId: '-1',
              pluginId: header.name,
              methodName: m.name,
              options: options || {}
            });
          };
        } else {
          proxy[m.name] = function(options) {
            return cap.nativePromise(header.name, m.name, options);
          };
        }
      })(methods[i]);
    }
    proxy.addListener = function(eventName, listenerFunc) {
      return cap.addListener(header.name, eventName, listenerFunc);
    };
    proxy.removeListener = function(callbackId, eventName, listenerFunc) {
      if (callbackId && typeof callbackId === 'object') {
        return cap.removeListener(header.name, callbackId.callbackId, callbackId.eventName, listenerFunc);
      }
      return cap.removeListener(header.name, callbackId, eventName, listenerFunc);
    };
    proxy.removeAllListeners = function() {
      var map = pluginListeners[header.name];
      if (map) {
        var names = Object.keys(map);
        for (var k = 0; k < names.length; k++) {
          var arr = map[names[k]];
          for (var j = 0; j < arr.length; j++) {
            delete callbacks[arr[j].callbackId];
          }
        }
      }
      delete pluginListeners[header.name];
      return cap.nativePromise(header.name, 'removeAllListeners', {});
    };
    cap.Plugins[header.name] = proxy;
  }

  for (var h = 0; h < cap.PluginHeaders.length; h++) {
    createPluginProxy(cap.PluginHeaders[h]);
  }

  // Expose CapacitorCustomPlatform so real @capacitor/core recognizes platform='ohos' & isNativePlatform()=true
  win.CapacitorCustomPlatform = {
    name: cap.platform,
    plugins: cap.Plugins
  };
  win.Capacitor = cap;

  // Optional CapacitorHttp global fetch / XMLHttpRequest patching (matches upstream plugins.CapacitorHttp.enabled)
  if (BOOT.httpPatched === true && cap.Plugins && cap.Plugins.CapacitorHttp) {
    var shouldInterceptHttpUrl = function(rawUrl) {
      if (!rawUrl || typeof rawUrl !== 'string') { return false; }
      var resolved;
      try {
        resolved = new URL(rawUrl, win.location ? win.location.href : effectiveServerUrl);
      } catch (e) {
        return false;
      }
      if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') { return false; }
      if (isOriginAllowed(resolved.origin)) { return false; }
      return true;
    };

    var normalizeFetchHeaders = function(h) {
      var out = {};
      if (!h) { return out; }
      if (typeof h.forEach === 'function') {
        h.forEach(function(val, key) { out[key] = String(val); });
      } else if (Array.isArray(h)) {
        for (var i = 0; i < h.length; i++) {
          if (h[i] && h[i].length >= 2) { out[String(h[i][0])] = String(h[i][1]); }
        }
      } else if (typeof h === 'object') {
        var ks = Object.keys(h);
        for (var j = 0; j < ks.length; j++) { out[ks[j]] = String(h[ks[j]]); }
      }
      return out;
    };

    if (typeof win.fetch === 'function' && !win.CapacitorWebFetch) {
      var origFetch = win.fetch.bind(win);
      win.CapacitorWebFetch = origFetch;
      win.fetch = function(resource, init) {
        var urlStr = '';
        var opts = init || {};
        if (typeof resource === 'string') {
          urlStr = resource;
        } else if (resource && typeof resource.url === 'string') {
          urlStr = resource.url;
          // Preserve Request.body semantics by delegating Request instances with body to origFetch
          if (resource.body !== null && resource.body !== undefined && opts.body === undefined) {
            return origFetch(resource, init);
          }
          if (!opts.method && resource.method) { opts = Object.assign({ method: resource.method }, opts); }
          if (!opts.headers && resource.headers) { opts = Object.assign({ headers: resource.headers }, opts); }
          if (!opts.redirect && resource.redirect) { opts = Object.assign({ redirect: resource.redirect }, opts); }
          if (!opts.signal && resource.signal) { opts = Object.assign({ signal: resource.signal }, opts); }
        }
        if (!shouldInterceptHttpUrl(urlStr) || (opts.signal && opts.signal.aborted)) {
          return origFetch(resource, init);
        }
        var headersObj = normalizeFetchHeaders(opts.headers);
        var reqPayload = {
          url: urlStr,
          method: (opts.method || 'GET').toUpperCase(),
          headers: headersObj,
          responseType: 'arraybuffer'
        };
        if (opts.redirect === 'manual' || opts.redirect === 'error') {
          reqPayload.disableRedirects = true;
        }
        if (opts.body !== undefined && opts.body !== null) {
          if (typeof opts.body === 'string') {
            reqPayload.data = opts.body;
          } else if (typeof URLSearchParams !== 'undefined' && opts.body instanceof URLSearchParams) {
            reqPayload.data = opts.body.toString();
            if (!headersObj['Content-Type'] && !headersObj['content-type']) {
              headersObj['Content-Type'] = 'application/x-www-form-urlencoded;charset=UTF-8';
            }
          } else {
            return origFetch(resource, init);
          }
        }
        return new Promise(function(resolve, reject) {
          var settled = false;
          var sig = opts.signal;
          var onAbort = null;
          if (sig && typeof sig.addEventListener === 'function') {
            onAbort = function() {
              if (settled) { return; }
              settled = true;
              var abortErr = typeof DOMException === 'function'
                ? new DOMException('The operation was aborted.', 'AbortError')
                : new Error('AbortError');
              reject(abortErr);
            };
            sig.addEventListener('abort', onAbort, { once: true });
          }
          var cleanupSig = function() {
            if (sig && onAbort && typeof sig.removeEventListener === 'function') {
              sig.removeEventListener('abort', onAbort);
            }
          };
          cap.Plugins.CapacitorHttp.request(reqPayload).then(function(nativeRes) {
            cleanupSig();
            if (settled) { return; }
            settled = true;
            var statusNum = typeof nativeRes.status === 'number' ? nativeRes.status : 200;
            if (opts.redirect === 'error' && statusNum >= 300 && statusNum < 400) {
              reject(new TypeError('Failed to fetch: redirect mode is error'));
              return;
            }
            var respInit = {
              status: statusNum,
              headers: nativeRes.headers || {}
            };
            var noBody = statusNum === 204 || statusNum === 205 || statusNum === 304;
            if (noBody) {
              resolve(new Response(null, respInit));
              return;
            }
            var bodyPayload = '';
            if (typeof nativeRes.data === 'string' && nativeRes.data.length > 0) {
              try {
                var binStr = win.atob(nativeRes.data);
                var bytes = new Uint8Array(binStr.length);
                for (var bi = 0; bi < binStr.length; bi++) {
                  bytes[bi] = binStr.charCodeAt(bi);
                }
                bodyPayload = bytes;
              } catch (_) {
                bodyPayload = nativeRes.data;
              }
            } else if (nativeRes.data !== undefined && nativeRes.data !== null && typeof nativeRes.data !== 'string') {
              bodyPayload = JSON.stringify(nativeRes.data);
            }
            resolve(new Response(bodyPayload, respInit));
          }, function(err) {
            cleanupSig();
            if (settled) { return; }
            settled = true;
            reject(err);
          });
        });
      };
    }

    if (typeof win.XMLHttpRequest === 'function' && !win.CapacitorWebXMLHttpRequest) {
      var OrigXHR = win.XMLHttpRequest;
      win.CapacitorWebXMLHttpRequest = OrigXHR;
      var PatchedXHR = function() {
        this._orig = new OrigXHR();
        this._native = false;
        this._method = 'GET';
        this._url = '';
        this._async = true;
        this._headers = {};
        this._respHeaders = {};
        this._listeners = Object.create(null);
        this._reqToken = 0;
        this.readyState = 0;
        this.status = 0;
        this.statusText = '';
        this.responseText = '';
        this.response = '';
        this.responseURL = '';
        this.responseType = '';
        this.timeout = 0;
        this.withCredentials = false;
        this.onreadystatechange = null;
        this.onload = null;
        this.onloadend = null;
        this.onerror = null;
        this.onabort = null;
      };
      PatchedXHR.UNSENT = 0;
      PatchedXHR.OPENED = 1;
      PatchedXHR.HEADERS_RECEIVED = 2;
      PatchedXHR.LOADING = 3;
      PatchedXHR.DONE = 4;
      PatchedXHR.prototype._emit = function(name) {
        var ev = { type: name, target: this };
        var handler = this['on' + name];
        if (typeof handler === 'function') { try { handler.call(this, ev); } catch (_) {} }
        var list = this._listeners[name];
        if (list) {
          var copy = list.slice();
          for (var i = 0; i < copy.length; i++) {
            try { copy[i].call(this, ev); } catch (_) {}
          }
        }
      };
      // Single event source: store listeners only in _listeners and dispatch exclusively via _emit()
      PatchedXHR.prototype.addEventListener = function(name, fn) {
        if (typeof fn !== 'function') { return; }
        if (!this._listeners[name]) { this._listeners[name] = []; }
        if (this._listeners[name].indexOf(fn) < 0) {
          this._listeners[name].push(fn);
        }
      };
      PatchedXHR.prototype.removeEventListener = function(name, fn) {
        var list = this._listeners[name];
        if (list) {
          for (var i = list.length - 1; i >= 0; i--) {
            if (list[i] === fn) { list.splice(i, 1); }
          }
        }
      };
      PatchedXHR.prototype.open = function(method, url, asyncFlag) {
        this._reqToken += 1;
        this._method = String(method || 'GET').toUpperCase();
        this._url = String(url || '');
        this._async = asyncFlag !== false;
        this._headers = {};
        this._respHeaders = {};
        this.status = 0;
        this.statusText = '';
        this.responseText = '';
        this.response = '';
        this.responseURL = '';
        this._native = this._async && shouldInterceptHttpUrl(this._url);
        if (this._native) {
          this.readyState = 1;
          this._emit('readystatechange');
        } else {
          this._orig.open.apply(this._orig, arguments);
        }
      };
      PatchedXHR.prototype.setRequestHeader = function(k, v) {
        if (this._native) {
          this._headers[String(k)] = String(v);
        } else {
          this._orig.setRequestHeader(k, v);
        }
      };
      PatchedXHR.prototype.getResponseHeader = function(name) {
        if (!this._native) { return this._orig.getResponseHeader(name); }
        var lower = String(name || '').toLowerCase();
        var ks = Object.keys(this._respHeaders);
        for (var i = 0; i < ks.length; i++) {
          if (ks[i].toLowerCase() === lower) { return String(this._respHeaders[ks[i]]); }
        }
        return null;
      };
      PatchedXHR.prototype.getAllResponseHeaders = function() {
        if (!this._native) { return this._orig.getAllResponseHeaders(); }
        var ks = Object.keys(this._respHeaders);
        var lines = [];
        for (var i = 0; i < ks.length; i++) {
          lines.push(ks[i].toLowerCase() + ': ' + String(this._respHeaders[ks[i]]));
        }
        return lines.join('\\r\\n');
      };
      PatchedXHR.prototype.abort = function() {
        this._reqToken += 1;
        if (!this._native) {
          this._orig.abort();
          return;
        }
        if (this.readyState > 0 && this.readyState < 4) {
          this.status = 0;
          this.readyState = 4;
          this._emit('readystatechange');
          this._emit('abort');
          this._emit('loadend');
        }
      };
      PatchedXHR.prototype.send = function(body) {
        var self = this;
        // Delegate binary responseType (arraybuffer/blob) OR non-string request bodies
        // (FormData, Blob, ArrayBuffer, TypedArray, URLSearchParams) to original XHR so binary/multipart payloads are never mangled.
        var hasNonStringBody = body !== undefined && body !== null && typeof body !== 'string';
        if (this._native && (this.responseType === 'arraybuffer' || this.responseType === 'blob' || hasNonStringBody)) {
          this._native = false;
          this._orig.open(this._method, this._url, this._async);
          var hks = Object.keys(this._headers);
          for (var hi = 0; hi < hks.length; hi++) {
            this._orig.setRequestHeader(hks[hi], this._headers[hks[hi]]);
          }
        }
        if (!this._native) {
          this._orig.responseType = this.responseType;
          this._orig.timeout = this.timeout;
          this._orig.withCredentials = this.withCredentials;
          this._orig.onreadystatechange = function() {
            self.readyState = self._orig.readyState;
            self.status = self._orig.status;
            self.statusText = self._orig.statusText;
            if (self.responseType === '' || self.responseType === 'text') {
              try { self.responseText = self._orig.responseText; } catch (_) {}
            }
            try { self.response = self._orig.response; } catch (_) {}
            self.responseURL = self._orig.responseURL;
            self._emit('readystatechange');
          };
          this._orig.onload = function() { self._emit('load'); };
          this._orig.onloadend = function() { self._emit('loadend'); };
          this._orig.onerror = function() { self._emit('error'); };
          this._orig.onabort = function() { self._emit('abort'); };
          this._orig.send(body);
          return;
        }
        var myToken = this._reqToken;
        var reqPayload = {
          url: this._url,
          method: this._method,
          headers: this._headers,
          responseType: this.responseType === 'json' ? 'json' : 'text'
        };
        if (this.timeout > 0) {
          reqPayload.connectTimeout = this.timeout;
          reqPayload.readTimeout = this.timeout;
        }
        if (typeof body === 'string') {
          reqPayload.data = body;
        }
        cap.Plugins.CapacitorHttp.request(reqPayload).then(function(nativeRes) {
          if (self._reqToken !== myToken) { return; }
          self._respHeaders = nativeRes.headers || {};
          self.status = typeof nativeRes.status === 'number' ? nativeRes.status : 200;
          self.responseURL = nativeRes.url || self._url;
          var txt = typeof nativeRes.data === 'string'
            ? nativeRes.data
            : (nativeRes.data === undefined || nativeRes.data === null ? '' : JSON.stringify(nativeRes.data));
          self.responseText = txt;
          self.response = self.responseType === 'json' ? nativeRes.data : txt;
          self.readyState = 4;
          self._emit('readystatechange');
          self._emit('load');
          self._emit('loadend');
        }, function() {
          if (self._reqToken !== myToken) { return; }
          self.status = 0;
          self.readyState = 4;
          self._emit('readystatechange');
          self._emit('error');
          self._emit('loadend');
        });
      };
      win.XMLHttpRequest = PatchedXHR;
    }
  }
})(window);
`;
  }
}
