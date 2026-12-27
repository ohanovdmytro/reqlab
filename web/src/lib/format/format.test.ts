import { describe, expect, it } from 'vitest';
import { prettyMarkup } from './markup.ts';
import { dayLabel, fmtBytes, fmtClock, fmtMs } from './units.ts';

describe('prettyMarkup', () => {
  it('indents XML and keeps short text inline', () => {
    expect(prettyMarkup('<?xml version="1.0"?><a><b x="1">hi</b><c/><d></d><!-- n --></a>', false)).toBe(
      '<?xml version="1.0"?>\n<a>\n  <b x="1">hi</b>\n  <c/>\n  <d></d>\n  <!-- n -->\n</a>',
    );
  });
  it('handles HTML void elements, case and raw script', () => {
    const out = prettyMarkup('<HTML><body><br><img src="a>b"><script>\n    var a = 1;\n    if (a < 2) {}\n</script><p>t</p></body></HTML>', true);
    expect(out).toBe('<HTML>\n  <body>\n    <br>\n    <img src="a>b">\n    <script>\n      var a = 1;\n      if (a < 2) {}\n    </script>\n    <p>t</p>\n  </body>\n</HTML>');
  });
  it('keeps CDATA and tolerates garbage', () => {
    expect(prettyMarkup('<a><![CDATA[x<y]]></a>', false)).toBe('<a>\n  <![CDATA[x<y]]>\n</a>');
    expect(() => prettyMarkup('<a><b></a> < oops', false)).not.toThrow();
  });
});

describe('units', () => {
  it('fmtBytes', () => {
    expect(fmtBytes(933)).toBe('933 B');
    expect(fmtBytes(2048)).toBe('2.00 KB');
    expect(fmtBytes(20480)).toBe('20.0 KB');
    expect(fmtBytes(2 * 1048576)).toBe('2.00 MB');
    expect(fmtBytes(null)).toBe('—');
  });
  it('fmtMs', () => {
    expect(fmtMs(4.4)).toBe('4 ms');
    expect(fmtMs(1500)).toBe('1.50 s');
    expect(fmtMs(125000)).toBe('2m 5s');
    expect(fmtMs(undefined)).toBe('—');
  });
  it('24h clock and day labels', () => {
    const d = new Date(2026, 10, 27, 19, 5);
    expect(fmtClock(d.getTime())).toBe('19:05');
    expect(dayLabel(d.getTime(), d.getTime())).toBe('Today');
    expect(dayLabel(d.getTime() - 86400000, d.getTime())).toBe('Yesterday');
  });
});
