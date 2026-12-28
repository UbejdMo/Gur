import { fireEvent, render, screen } from '@testing-library/react-native';
import { GuestPanel } from '@/components/GuestPanel';
import { cleanName, guestName, setGuestName } from '@/online/guestName';

// A guest has a name too: chosen once, kept on the device, used in both games.

beforeEach(() => localStorage.clear());

it('shows a player the name the others will see, as the game server would make it', () => {
  // the same as in apps/server/test/lobby.test.ts
  expect(cleanName('  Ubejd  ')).toBe('Ubejd');
  expect(cleanName('Çelë Ö-1')).toBe('Çelë Ö-1');
  expect(cleanName('<>')).toBe('');
  expect(cleanName('<script>alert(1)</script>')).toBe('scriptalert1scri');
  expect(cleanName("'; drop table profiles; --")).toBe("' drop table pro");
  expect(cleanName('Z\u0335\u0321\u0334a\u0337l\u0335g\u0338o')).toBe('Zalgo');
  expect(cleanName('a'.repeat(5_000))).toBe('a'.repeat(16));
  expect(cleanName('𝒜'.repeat(20))).toBe('𝒜'.repeat(16));
  expect(cleanName('Ce\u0308le\u0308')).toBe('Cëlë');
});

it('keeps it on the device, also one kept by an older version of the app', () => {
  expect(guestName()).toBe('');
  expect(setGuestName('  Ana   Krasniqi  ')).toBe('Ana Krasniqi');
  expect(guestName()).toBe('Ana Krasniqi');
  // nothing left of it: the name from before stays
  expect(setGuestName(' ★★★ ')).toBe('');
  expect(guestName()).toBe('Ana Krasniqi');
  localStorage.setItem('gur.name', '<b>Ana</b> with a very long name');
  expect(guestName()).toBe('bAnab with a ver');
});

it('is chosen in a panel of its own, which says what the others will see', async () => {
  const signIn = jest.fn(async () => {});
  await render(<GuestPanel signIn={{ busy: false, problem: null, signIn }} />);
  const field = screen.getByLabelText('Name to play under');
  expect(field).toHaveProp('maxLength', 16);
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByTestId('guest-said')).toHaveTextContent('Please choose a name');
  await fireEvent.changeText(field, 'Ana <b>K');
  expect(screen.queryByTestId('guest-said')).toBeNull();
  await fireEvent(field, 'submitEditing');
  expect(screen.getByTestId('guest-said')).toHaveTextContent('Saved. The others will see you as Ana bK.');
  expect(field).toHaveProp('value', 'Ana bK');
  expect(guestName()).toBe('Ana bK');
  await fireEvent.press(screen.getByTestId('guest-sign-in'));
  expect(signIn).toHaveBeenCalledTimes(1);
});

it('without accounts in the app there is only the name', async () => {
  setGuestName('Ana');
  await render(<GuestPanel signIn={null} />);
  expect(screen.getByLabelText('Name to play under')).toHaveProp('value', 'Ana');
  expect(screen.queryByTestId('guest-sign-in')).toBeNull();
});
