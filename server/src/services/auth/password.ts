import bcrypt from 'bcryptjs';

const COST = 10;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export function checkPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * A real hash of a random string, compared against when the email is unknown. This makes a
 * wrong email take as long as a wrong password, so timing does not reveal which accounts exist.
 */
export const DUMMY_HASH = bcrypt.hashSync(`no-such-user-${Math.random()}`, COST);
