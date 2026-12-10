import { isDisplayWindowSender, replaceDisplayMarkup } from '../../src/features/display-message-boundary';
import { formatInlineMarkup } from '../../src/format-inline';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import * as ts from 'typescript';

describe('display message security', () => {
  const origin = 'https://forge.invalid';
  const opener = {} as Window;
  test('only the same-origin established opener can use the Window transport', () => {
    const event = (o: string, source: Window | null) => ({ origin: o, source } as MessageEvent);
    expect(isDisplayWindowSender(event(origin, opener), origin, opener)).toBe(true);
    expect(isDisplayWindowSender(event('https://evil.invalid', opener), origin, opener)).toBe(false);
    expect(isDisplayWindowSender(event(origin, {} as Window), origin, opener)).toBe(false);
    expect(isDisplayWindowSender(event('null', opener), origin, opener)).toBe(false);
    expect(isDisplayWindowSender(event(origin, null), origin, null)).toBe(false);
  });
  test.each([
    '<img src=x onerror="alert(1)"><span onclick="alert(1)">Safe</span>',
    '<svg><foreignObject><iframe srcdoc="<script>alert(1)</script>"></iframe></foreignObject></svg>Safe',
    '<math><mtext><style><!--</style><img title="--><img src=x onerror=alert(1)>">Safe',
    '<a href="javascript:alert(1)">Safe</a><script>alert(1)</script>',
    '<div id="script" name="opener" style="position:fixed" onanimationstart="alert(1)">Safe</div>',
  ])('legacy markup is rebuilt without executable attributes or elements: %s', markup => {
    const target = document.createElement('div');
    replaceDisplayMarkup(target, markup);
    expect(target.querySelector('script,img,svg,math,iframe,style,a')).toBeNull();
    expect(target.querySelector('[onclick],[onerror],[style],[id],[name]')).toBeNull();
    expect(target.textContent).not.toContain('alert(1)');
  });
  test('legitimate line/speaker formatting and inert markup survive', () => {
    const target = document.createElement('div');
    replaceDisplayMarkup(target, '<div class="line" data-line="4"><span class="s1"><strong>Hello</strong></span><br>world</div>');
    expect(target.querySelector('.line[data-line="4"] .s1 strong')?.textContent).toBe('Hello');
    expect(target.querySelector('br')).not.toBeNull();
    expect(target.textContent).toBe('Helloworld');
  });
  test('actual formatter colors, highlights and speaker styles survive', () => {
    const target = document.createElement('div');
    replaceDisplayMarkup(target, formatInlineMarkup('[color=#f80]Orange[/color] [bg=#ff0]Highlight[/bg] [speaker=2]Speaker[/speaker]'));
    const spans = target.querySelectorAll('span');
    expect(spans[0].style.color).toBe('rgb(255, 136, 0)');
    expect(spans[1].style.backgroundColor).toBe('rgb(255, 255, 0)');
    expect(spans[2].style.color).toContain('--s2-color');
  });
  test('paint allowlist rejects CSS URLs and layout manipulation', () => {
    const target = document.createElement('div');
    replaceDisplayMarkup(target, '<span style="background:url(https://evil.invalid);position:fixed;color:red">Text</span>');
    expect(target.innerHTML).not.toContain('url(');
    expect(target.innerHTML).not.toContain('fixed');
    expect(target.querySelector('span')?.style.color).toBe('red');
  });
  test('canonical formatter rejects complete color/background attribute breakouts', () => {
    for (const tag of ['color', 'bg']) {
      const html = formatInlineMarkup(`[${tag}=rgb(0,0,0)" onanimationstart="alert(1)]Safe[/${tag}]`);
      const target = document.createElement('div'); target.innerHTML = html;
      expect(target.querySelector('[onanimationstart]')).toBeNull();
      expect(target.textContent).toBe('Safe');
    }
    expect(formatInlineMarkup('[color=rgb(10,20,30)]Safe[/color]')).toContain('color:rgb(10,20,30)');
  });
  test('every standalone display Window listener denies foreign origins and unexpected senders', () => {
    const html = readFileSync(resolve(__dirname, '../../display.html'), 'utf8');
    const handlers: string[] = [];
    for (const script of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      const source = ts.createSourceFile('display.js', script[1], ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
      const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node) && node.expression.getText(source) === 'window.addEventListener'
          && node.arguments[0]?.getText(source).replace(/["']/g, '') === 'message') handlers.push(node.arguments[1].getText(source));
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(handlers.length).toBe(3);
    for (const source of handlers) {
      const opener = {}; const received: unknown[] = [];
      const callback = runInNewContext(`(${source})`, { window: { opener }, location: { origin }, handleDisplayMessage: (data: unknown) => received.push(data) });
      expect(() => callback({ origin: 'https://evil.invalid', source: opener, data: { type: 'tp:script', rawText: 'Attack' } })).not.toThrow();
      expect(() => callback({ origin, source: {}, data: { type: 'tp:script', rawText: 'Attack' } })).not.toThrow();
      expect(received).toEqual([]);
      if (source.includes('handleDisplayMessage')) { callback({ origin, source: opener, data: { type: 'tp:script', rawText: 'Legitimate' } }); expect(received).toHaveLength(1); }
    }
  });
});
