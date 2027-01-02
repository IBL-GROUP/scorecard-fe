import { useEffect, useState } from 'react';
import { Box, Flex } from '@chakra-ui/react';
import { colors } from '@/constants/theme';
import { joinPortalPath } from '@/utils/session';
import { useTokenStanding } from './tokens';

/**
 * The person's IBL Tokens in the header: ⚡ balance, "2×" in a double month,
 * and a short "+n" when this dashboard just earned some. Opens their wallet in
 * the ONE Thunder portal. Hidden until the token service answers.
 */
const GOLD = '#F5B800';

function Bolt() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
    </svg>
  );
}

export function TokenPill() {
  const s = useTokenStanding();
  const [flash, setFlash] = useState<number | null>(null);

  useEffect(() => {
    if (!s?.earned || Date.now() - s.earned.at > 2000) return undefined;
    setFlash(s.earned.amount);
    const id = window.setTimeout(() => setFlash(null), 1600);
    return () => window.clearTimeout(id);
  }, [s?.earned]);

  if (!s) return null;
  const balance = s.balance.toLocaleString('en-US');
  return (
    <Box
      as="a"
      position="relative"
      display="inline-flex"
      alignItems="center"
      gap="6px"
      h="32px"
      pl="4px"
      pr="10px"
      borderRadius="999px"
      border={`1px solid ${colors.border}`}
      bg={colors.cardBg}
      color={colors.darkText}
      fontSize="13px"
      fontWeight={700}
      whiteSpace="nowrap"
      flexShrink={0}
      textDecoration="none"
      _hover={{ borderColor: GOLD }}
      {...{ href: joinPortalPath('dashboard?view=tokens'), target: '_blank', rel: 'noopener' }}
      title={`Your IBL Tokens: ${balance}${s.level ? ` · ${s.level[0].toUpperCase()}${s.level.slice(1)}` : ''}${s.multiplier > 1 ? ` · ${s.multiplier}× this month` : ''}. Open your wallet in ONE Thunder.`}
      aria-label={`IBL Tokens: ${balance}. Open your wallet`}
    >
      <Flex as="span" align="center" justify="center" w="24px" h="24px" borderRadius="999px" bg={GOLD} color="#161631">
        <Bolt />
      </Flex>
      <Box as="span" css={{ fontVariantNumeric: 'tabular-nums' }}>{balance}</Box>
      {s.multiplier > 1 ? (
        <Box as="span" px="5px" borderRadius="4px" bg="#233A87" color="#fff" fontSize="11px" lineHeight="16px">
          {s.multiplier}×
        </Box>
      ) : null}
      {flash ? (
        <Box
          as="span"
          key={s.earned?.at}
          position="absolute"
          right="6px"
          top="-6px"
          px="6px"
          borderRadius="999px"
          bg={GOLD}
          color="#161631"
          fontSize="11px"
          lineHeight="16px"
          pointerEvents="none"
          css={{
            animation: 'ot-token-rise 1.6s ease-out forwards',
            '@keyframes ot-token-rise': {
              '0%': { opacity: 0, transform: 'translateY(6px)' },
              '15%': { opacity: 1, transform: 'translateY(0)' },
              '75%': { opacity: 1, transform: 'translateY(-4px)' },
              '100%': { opacity: 0, transform: 'translateY(-10px)' },
            },
            '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
          }}
        >
          +{flash}
        </Box>
      ) : null}
    </Box>
  );
}
