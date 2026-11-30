// The feature check. A plain script, not a module, written in old-style
// JavaScript, so it still runs in browsers that can't load the rest of the
// SDK. Load it in <head>, after the CSP and before the import map:
//
//   <script src="../../sdk/support.js"></script>
//
// It sets window.ThinVeilSupport = { ok, missing }. When something is
// missing, it shows a message saying what, and startApp() doesn't start.

(function () {
  'use strict';

  var missing = [];

  function hasModules() {
    return 'noModule' in document.createElement('script');
  }

  function hasImportMaps() {
    return typeof HTMLScriptElement !== 'undefined'
      && typeof HTMLScriptElement.supports === 'function'
      && HTMLScriptElement.supports('importmap');
  }

  function hasWebGl2() {
    try {
      if (typeof WebGL2RenderingContext === 'undefined') return false;
      var gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return false;
      // Give the test context back, so the space's own context isn't one too many.
      var lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (error) {
      return false;
    }
  }

  if (!hasModules()) missing.push('JavaScript modules');
  if (!hasImportMaps()) missing.push('import maps');
  if (!hasWebGl2()) missing.push('WebGL2');

  window.ThinVeilSupport = { ok: missing.length === 0, missing: missing.slice() };
  if (missing.length === 0) return;

  function list(names) {
    if (names.length === 1) return names[0];
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  function show() {
    var box = document.createElement('div');
    box.className = 'tv-support';
    box.setAttribute('role', 'alert');
    var style = box.style;
    style.position = 'fixed';
    style.top = '0';
    style.right = '0';
    style.bottom = '0';
    style.left = '0';
    style.zIndex = '1000';
    style.padding = '24px';
    style.overflow = 'auto';
    style.background = '#101018';
    style.color = '#ffffff';
    style.font = '18px/1.5 system-ui, sans-serif';

    var title = document.createElement('h1');
    title.textContent = 'ThinVeil can\'t run in this browser';
    title.style.fontSize = '24px';
    title.style.margin = '0 0 16px';

    var reason = document.createElement('p');
    reason.textContent = 'It needs ' + list(missing) + ', which this browser doesn\'t have.';

    var fix = document.createElement('p');
    fix.textContent = 'Open this page in a current version of Chrome, Edge, Firefox or Safari. If WebGL2 is missing there too, turn on hardware acceleration in the browser\'s settings.';

    box.appendChild(title);
    box.appendChild(reason);
    box.appendChild(fix);
    document.body.appendChild(box);
  }

  if (document.body) show();
  else document.addEventListener('DOMContentLoaded', show);
}());
