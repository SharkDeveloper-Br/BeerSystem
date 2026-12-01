import { loginBloqueado, registrarLogin } from '../limite-login';

describe('limite de login', () => {
  test('trava depois de 5 erros e solta depois de 15 min', () => {
    const t = 1_000_000;
    for (let i = 0; i < 4; i++) registrarLogin('A@x.com', false, t);
    expect(loginBloqueado('a@x.com', t)).toBe(false);
    registrarLogin('a@x.com', false, t);
    expect(loginBloqueado('a@x.com', t)).toBe(true);
    expect(loginBloqueado('a@x.com', t + 15 * 60 * 1000 + 1)).toBe(false);
  });

  test('acerto zera o contador', () => {
    for (let i = 0; i < 4; i++) registrarLogin('b@x.com', false);
    registrarLogin('b@x.com', true);
    registrarLogin('b@x.com', false);
    expect(loginBloqueado('b@x.com')).toBe(false);
  });
});
