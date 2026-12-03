// A sortable column header, shared by every table (see features/table/useTableSort).

import { Box, Flex, type BoxProps } from '@chakra-ui/react';
import type { KeyboardEvent, ReactNode } from 'react';
import { FiArrowDown, FiArrowUp } from 'react-icons/fi';
import { colors } from '@/constants/theme';
import type { HelpText } from '@/ui/help';
import { InfoTip } from '@/ui/overlay';
import type { SortBinding } from '@/features/table/useTableSort';

export interface SortHeaderProps extends SortBinding, Omit<BoxProps, 'onClick' | 'children' | 'dir'> {
  /** `th` in an HTML table; `div` for a cell of a grid table. */
  as?: 'th' | 'div';
  label: ReactNode;
  /** The column's (?) tip; clicking it does not sort. */
  help?: HelpText;
  /** The title column sits left, every other column centre. */
  align?: 'start' | 'center';
}

export function SortHeader({ as = 'th', label, help, align = 'center', active, dir, onSort, ...rest }: SortHeaderProps) {
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSort();
    }
  };
  return (
    <Box
      as={as}
      role={as === 'div' ? 'columnheader' : undefined}
      tabIndex={as === 'div' ? 0 : undefined}
      onKeyDown={as === 'div' ? onKey : undefined}
      aria-sort={active ? (dir === 1 ? 'ascending' : 'descending') : 'none'}
      title="Sort"
      onClick={onSort}
      cursor="pointer"
      userSelect="none"
      fontSize="13px"
      fontWeight={700}
      color={colors.darkText}
      whiteSpace="nowrap"
      textAlign={align === 'center' ? 'center' : 'left'}
      {...rest}
    >
      <Flex align="center" gap="4px" justify={align === 'center' ? 'center' : 'flex-start'}>
        {label}
        {active && (dir === 1 ? <FiArrowUp size={12} /> : <FiArrowDown size={12} />)}
        {help && (
          <Box as="span" display="inline-flex" onClick={(e) => e.stopPropagation()}>
            <InfoTip help={help} size={12} />
          </Box>
        )}
      </Flex>
    </Box>
  );
}
