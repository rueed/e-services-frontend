import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';

test('login slide cancels short drags, reveals the form and supports keyboard activation without submitting', async () => {
  const dom = new JSDOM('<div id="root"></div>');
  const {window} = dom;
  const {document} = window;
  Object.assign(globalThis, {window, document, IS_REACT_ACT_ENVIRONMENT:true});
  const {act, createElement:h} = await import('react');
  const {createRoot} = await import('react-dom/client');
  const {MemoryRouter} = await import('react-router-dom');
  const vite = await createServer({ mode: 'test', server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true},appType:'custom'});
  const root = createRoot(document.getElementById('root'));
  try {
    const {default:Login} = await vite.ssrLoadModule('/src/pages/auth/LoginPage.jsx');
    const {AuthContext} = await vite.ssrLoadModule('/src/context/AuthContext.js');
    let calls = 0;
    await act(async () => root.render(h(AuthContext.Provider,{value:{login:()=>calls++}},h(MemoryRouter,null,h(Login)))));
    const slide = document.querySelector('.login-slide');
    slide.setPointerCapture = () => {};
    Object.defineProperty(slide,'clientWidth',{value:340});
    Object.defineProperty(slide.firstElementChild,'offsetWidth',{value:54});
    function drag(start,x) {
      for (const [type,clientX] of [['pointerdown',start],['pointermove',x],['pointerup',x]]) {
        slide.dispatchEvent(new window.PointerEvent(type,{bubbles:true,isPrimary:true,pointerId:1,clientX}));
      }
      slide.dispatchEvent(new window.MouseEvent('click',{bubbles:true,detail:1}));
    }
    await act(async()=>drag(310,50));
    assert.equal(document.querySelector('form'),null);
    await act(async()=>drag(10,50));
    assert.equal(document.querySelector('form'),null);
    await act(async()=>drag(10,270));
    assert.ok(document.querySelector('#email'));
    await act(async()=>document.querySelector('.login-return').click());
    await act(async()=>document.querySelector('.login-slide').click());
    assert.ok(document.querySelector('#password'));
    assert.equal(calls,0);
  } finally {
    await act(async()=>root.unmount());
    await vite.close();
    window.close();
  }
});
