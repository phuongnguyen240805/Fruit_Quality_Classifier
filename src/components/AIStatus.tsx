import { createContext } from 'react';

export type AIStatus = 'checking' | 'online' | 'offline';
export const AIStatusContext = createContext<AIStatus>('checking');
