import { z } from 'zod';

export const usernameInput = z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9_.-]{2,39}$/, 'Login 3–40 ta lotin harfi, raqam, nuqta, chiziq yoki pastki chiziqdan iborat bo‘lsin.');
const passwordLimit = z.string().min(1).refine(value => !value.includes('\0') && new TextEncoder().encode(value).length <= 72, 'Parol 72 baytdan oshmasin.');
export const passwordInput = passwordLimit.refine(value=>value.length>=10,'Parol kamida 10 ta belgidan iborat bo‘lsin.');
export const credentials = z.object({username:usernameInput,password:passwordInput});
export const loginInput = z.object({username:usernameInput,password:passwordLimit});
export const changeInput = z.object({currentPassword:passwordLimit,password:passwordInput});
