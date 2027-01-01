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
})(window);
`;
  }
}
