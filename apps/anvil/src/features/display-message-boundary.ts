/** Window messages and same-origin BroadcastChannel messages are distinct transports. */
export function isDisplayWindowSender(event: MessageEvent, origin: string, opener: Window | null): boolean {
  return Boolean(opener && origin !== 'null' && event.origin === origin && event.source === opener);
}

/** Rebuild legacy display markup using inert formatting nodes only. Never adopt
 * remote nodes, IDs, URLs or event attributes into the live document. */
export function replaceDisplayMarkup(target: HTMLElement, markup: string): void {
  if (markup.length > 2 * 1024 * 1024) throw new Error('Display payload too large');
  const inert = new DOMParser().parseFromString(markup, 'text/html');
  const fragment = target.ownerDocument.createDocumentFragment();
  const allowed = new Set(['DIV', 'SPAN', 'P', 'BR', 'B', 'STRONG', 'EM', 'I', 'U', 'S']);
  const blocked = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH']);
  const copy = (source: Node, parent: Node) => {
    if (source.nodeType === 3) { parent.appendChild(target.ownerDocument.createTextNode(source.textContent || '')); return; }
    if (source.nodeType !== 1) return;
    const element = source as Element;
    if (blocked.has(element.tagName)) return;
    const node = allowed.has(element.tagName) ? target.ownerDocument.createElement(element.tagName.toLowerCase()) : null;
    if (node) {
      const classes = element.getAttribute('class');
      if (classes) node.setAttribute('class', classes);
      // Re-create only the formatter's paint properties, never arbitrary CSS.
      const sourceStyle = (element as HTMLElement).style;
      const color = (value: string) => /^(?:#[\da-f]{3,8}|[a-z]{3,20}|rgba?\([\d\s.,%/]+\)|var\(--(?:s[12]|g[12])-color,\s*#[\da-f]{3,8}\))$/i.test(value);
      for (const property of ['color', 'background-color'] as const) {
        const value = sourceStyle.getPropertyValue(property).trim();
        if (color(value)) node.style.setProperty(property, value);
      }
      for (const [property, value] of [['font-size', 'inherit'], ['line-height', 'inherit'], ['padding', '0px 0.15em'], ['border-radius', '.2em']] as const) {
        if (sourceStyle.getPropertyValue(property) === value) node.style.setProperty(property, value);
      }
      for (const attr of Array.from(element.attributes)) {
        if (/^data-(?:i|line|index|idx|speaker|word|block|raw-line|tp-block|color|cue)(?:-[a-z]+)?$/.test(attr.name)) node.setAttribute(attr.name, attr.value);
      }
      parent.appendChild(node);
    }
    for (const child of Array.from(source.childNodes)) copy(child, node || parent);
  };
  for (const child of Array.from(inert.body.childNodes)) copy(child, fragment);
  target.replaceChildren(fragment);
}
