import { supportOf } from '../push';

const browser = { push: true, appleTouch: false, standalone: false, permission: 'default' };

describe('supportOf', () => {
  it('needs the home screen on an iPhone or iPad, and nowhere else', () => {
    expect(supportOf({ ...browser, push: false, appleTouch: true })).toBe('homeScreenFirst');
    expect(supportOf({ ...browser, appleTouch: true, standalone: true })).toBe('ready');
    expect(supportOf(browser)).toBe('ready');
  });

  it('knows when the browser can’t, or was told not to', () => {
    expect(supportOf({ ...browser, push: false })).toBe('unsupported');
    // An iPhone before iOS 16.4, from the home screen.
    expect(supportOf({ ...browser, push: false, appleTouch: true, standalone: true })).toBe('unsupported');
    expect(supportOf({ ...browser, permission: 'denied' })).toBe('blocked');
  });
});
