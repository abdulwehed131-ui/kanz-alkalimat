/* Small renderer for the site's page templates: {{ path }} holes, <sc-for>, <sc-if>, on* handlers. */
(function () {
  'use strict';
  var EVENTS = ['click', 'submit', 'input', 'change'];

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    var next = {}, k;
    for (k in this.state) next[k] = this.state[k];
    if (typeof patch === 'function') patch = patch(next);
    for (k in patch) next[k] = patch[k];
    this.state = next;
    if (this.__render) this.__render();
  };
  window.DCLogic = DCLogic;

  function lookup(path, scope) {
    var parts = path.trim().split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  function single(str) {
    var m = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/.exec(str);
    return m ? m[1] : null;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(p, scope);
      return v == null ? '' : String(v);
    });
  }
  function child(scope, name, value) {
    var s = Object.create(scope);
    s[name] = value;
    return s;
  }

  function renderNodes(nodes, scope, parent) {
    for (var i = 0; i < nodes.length; i++) renderNode(nodes[i], scope, parent);
  }
  function renderNode(node, scope, parent) {
    if (node.nodeType === 3) {
      parent.appendChild(document.createTextNode(node.nodeValue.indexOf('{{') < 0 ? node.nodeValue : interp(node.nodeValue, scope)));
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.localName;
    if (tag === 'sc-for') {
      var p = single(node.getAttribute('list') || '');
      var list = p ? lookup(p, scope) : null;
      var as = node.getAttribute('as') || 'item';
      if (list && list.length) {
        for (var j = 0; j < list.length; j++) renderNodes(node.childNodes, child(scope, as, list[j]), parent);
      }
      return;
    }
    if (tag === 'sc-if') {
      var q = single(node.getAttribute('value') || '');
      if (q && lookup(q, scope)) renderNodes(node.childNodes, scope, parent);
      return;
    }
    var el = node.namespaceURI && node.namespaceURI !== 'http://www.w3.org/1999/xhtml'
      ? document.createElementNS(node.namespaceURI, node.tagName)
      : document.createElement(tag);
    var attrs = node.attributes;
    for (var a = 0; a < attrs.length; a++) {
      var name = attrs[a].name, val = attrs[a].value;
      if (name.indexOf('hint-placeholder') === 0) continue;
      var lname = name.toLowerCase();
      if (lname.length > 2 && lname.indexOf('on') === 0 && EVENTS.indexOf(lname.slice(2)) >= 0) {
        var hp = single(val);
        var fn = hp ? lookup(hp, scope) : null;
        if (typeof fn === 'function') {
          el['on' + lname.slice(2)] = (function (f, ev) {
            return function (e) { if (ev === 'submit' && e && e.preventDefault) e.preventDefault(); f(e); };
          })(fn, lname.slice(2));
        }
        continue;
      }
      el.setAttribute(name, val.indexOf('{{') < 0 ? val : interp(val, scope));
    }
    var src = tag === 'template' ? node.content.childNodes : node.childNodes;
    renderNodes(src, scope, el);
    parent.appendChild(el);
  }

  function morph(oldP, newP) {
    var o = oldP.firstChild, n = newP.firstChild;
    while (n) {
      var nNext = n.nextSibling;
      if (!o) { oldP.appendChild(n); n = nNext; continue; }
      var oNext = o.nextSibling;
      if (o.nodeType !== n.nodeType || (o.nodeType === 1 && o.tagName !== n.tagName)) {
        oldP.replaceChild(n, o);
      } else if (o.nodeType === 3) {
        if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue;
      } else if (o.nodeType === 1) {
        var i, at;
        for (i = o.attributes.length - 1; i >= 0; i--) {
          at = o.attributes[i].name;
          if (!n.hasAttribute(at)) o.removeAttribute(at);
        }
        for (i = 0; i < n.attributes.length; i++) {
          at = n.attributes[i];
          if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
        }
        for (i = 0; i < EVENTS.length; i++) o['on' + EVENTS[i]] = n['on' + EVENTS[i]] || null;
        if (o.tagName !== 'TEXTAREA') morph(o, n);
      }
      o = oNext; n = nNext;
    }
    while (o) { var nx = o.nextSibling; oldP.removeChild(o); o = nx; }
  }

  window.DC = {
    mount: function (Component) {
      var tpl = document.getElementById('dc-template');
      var host = document.getElementById('dc-root');
      var inst = Component ? new Component({}) : null;
      if (inst && !inst.state) inst.state = {};
      var queued = false;
      function draw() {
        queued = false;
        var vals = inst && inst.renderVals ? inst.renderVals() || {} : {};
        var frag = document.createElement('div');
        renderNodes(tpl.content.childNodes, vals, frag);
        if (!host.firstChild) { while (frag.firstChild) host.appendChild(frag.firstChild); }
        else morph(host, frag);
      }
      if (inst) inst.__render = function () { if (!queued) { queued = true; Promise.resolve().then(draw); } };
      draw();
      if (location.hash) {
        var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (t) t.scrollIntoView();
      }
    }
  };
})();
