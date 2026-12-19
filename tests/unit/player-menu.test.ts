import { describe, expect, it } from 'vitest';
import { createPlayerDb, memoryStorage } from '@game/player-db';
import { createPlayerMenu } from '@ui/player-menu';

/** A menu over a fresh db; `accept` is whether the director takes the confirm. */
function setup(names: string[] = [], { accept = true, timing = { nameErrorMs: 1500 } } = {}) {
  const db = createPlayerDb(memoryStorage());
  for (const n of names) db.add(n);
  const active: string[] = [];
  let confirms = 0;
  const menu = createPlayerMenu({
    db,
    confirm(commit) {
      confirms++;
      if (accept) commit();
      return accept;
    },
    activate: (name) => active.push(name),
    timing,
  });
  menu.open();
  return { db, active, menu, confirms: () => confirms };
}

describe('player menu', () => {
  it('opens on name entry with no saved players, and Esc does nothing there', () => {
    const { menu } = setup();
    expect(menu.view(0)).toEqual({ mode: 'entry', error: null, canGoBack: false });
    menu.entryKey('Escape', '', 0);
    expect(menu.view(0)).toMatchObject({ mode: 'entry' });
  });

  it('lists each profile as v2 does, in all() order, then + NEW PLAYER, focus on the first row', () => {
    const { db, menu } = setup(['Ana', 'zed']);
    db.addCoins('Ana', 24);
    menu.open();
    expect(menu.view(0)).toEqual({
      mode: 'list',
      rows: ['ANA   34 GOLD', 'ZED   10 GOLD', '+ NEW PLAYER'],
      focus: 0,
    });
  });

  it.each([
    ['ArrowDown', 'ArrowUp'],
    ['KeyS', 'KeyW'],
  ])('%s and %s move the focus, wrapping both ways', (down, up) => {
    const { menu } = setup(['Ana', 'Zed']);
    const focus = () => (menu.view(0) as { focus: number }).focus;
    menu.key(up);
    expect(focus()).toBe(2);
    menu.key(down);
    expect(focus()).toBe(0);
    menu.key(down);
    menu.key(down);
    expect(focus()).toBe(2);
    menu.key(down);
    expect(focus()).toBe(0);
  });

  it.each(['Enter', 'NumpadEnter', 'Space'])('%s on a row confirms that profile', (code) => {
    const { menu, active } = setup(['Ana', 'Zed']);
    menu.key('ArrowDown');
    menu.key(code);
    expect(active).toEqual(['Zed']);
  });

  it('a refused confirm activates nothing', () => {
    const { menu, active, confirms } = setup(['Ana'], { accept: false });
    menu.key('Enter');
    expect(confirms()).toBe(1);
    expect(active).toEqual([]);
  });

  it('+ NEW PLAYER opens name entry; Esc goes back to the list, focus on the first row', () => {
    const { menu, confirms } = setup(['Ana']);
    menu.key('ArrowDown');
    menu.key('Enter');
    expect(confirms()).toBe(0);
    expect(menu.view(0)).toEqual({ mode: 'entry', error: null, canGoBack: true });
    menu.entryKey('Escape', 'Bo', 0);
    expect(menu.view(0)).toMatchObject({ mode: 'list', focus: 0 });
  });

  it('Enter with an empty name shows "Enter a name" for 1500 ms and writes nothing', () => {
    const { menu, db, confirms } = setup();
    menu.entryKey('Enter', '   ', 1000);
    expect(confirms()).toBe(0);
    expect(db.all()).toEqual([]);
    expect(menu.view(1000)).toMatchObject({ error: 'Enter a name' });
    expect(menu.view(2499)).toMatchObject({ error: 'Enter a name' });
    expect(menu.view(2500)).toMatchObject({ error: null });
  });

  it('times the error on timing.nameErrorMs, read live (the dev panel)', () => {
    const timing = { nameErrorMs: 400 };
    const { menu } = setup([], { timing });
    menu.entryKey('Enter', '', 0);
    expect(menu.view(399)).toMatchObject({ error: 'Enter a name' });
    expect(menu.view(400)).toMatchObject({ error: null });
    timing.nameErrorMs = 2000;
    expect(menu.view(1999)).toMatchObject({ error: 'Enter a name' });
  });

  it('a name matching a profile in another case shows "Name already taken"', () => {
    const { menu, db, confirms } = setup(['Ana']);
    menu.key('ArrowDown');
    menu.key('Enter');
    menu.entryKey('Enter', ' aNA ', 0);
    expect(confirms()).toBe(0);
    expect(db.all()).toEqual([{ name: 'Ana', coins: 10 }]);
    expect(menu.view(0)).toMatchObject({ mode: 'entry', error: 'Name already taken' });
  });

  it('a new error restarts the 1500 ms', () => {
    const { menu } = setup();
    menu.entryKey('Enter', '', 0);
    menu.entryKey('Enter', '', 1000);
    expect(menu.view(2000)).toMatchObject({ error: 'Enter a name' });
  });

  it('a valid name confirms: commit adds the profile with 10 gold and activates it', () => {
    const { menu, db, active } = setup();
    menu.entryKey('Enter', '  Bo  ', 0);
    expect(db.all()).toEqual([{ name: 'Bo', coins: 10 }]);
    expect(active).toEqual(['Bo']);
  });

  it('a refused confirm (outside player, or inside the lock) writes nothing', () => {
    const { menu, db, active, confirms } = setup([], { accept: false });
    menu.entryKey('Enter', 'Bo', 0);
    expect(confirms()).toBe(1);
    expect(db.all()).toEqual([]);
    expect(active).toEqual([]);
    expect(menu.view(0)).toEqual({ mode: 'entry', error: null, canGoBack: false });
  });
});
