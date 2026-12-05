import { createContext, useContext, type ReactNode, type FC } from 'react';
import { defaultTheme } from './tokens';
import type { ThemeTokens } from './tokens';

const ThemeContext = createContext<ThemeTokens>(defaultTheme);

export const useTheme = (): ThemeTokens => useContext(ThemeContext);

interface ThemeProviderProps {
  theme?: ThemeTokens;
  children: ReactNode;
}

export const ThemeProvider: FC<ThemeProviderProps> = ({ theme = defaultTheme, children }) => {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
};
