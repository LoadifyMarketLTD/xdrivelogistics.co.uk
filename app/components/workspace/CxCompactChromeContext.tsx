'use client';

import { createContext } from 'react';

/** Chrome-only permission: six recovery roles plus Owner Driver by explicit owner approval. */
export const CxCompactChromeContext = createContext(false);
