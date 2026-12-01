import React from 'react';
import {
  Box,
  Button,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  TextField,
} from '@mui/material';
import {
  Clear as ClearIcon,
  FilterAltOff as FilterAltOffIcon,
  Search as SearchIcon,
} from '@mui/icons-material';

interface DataTableToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  hasActiveFilters: boolean;
  onClearAll: () => void;
  onClearFiltersOnly?: () => void;
  activeFilterCount?: number;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  /** 'grid' renders filters in equal-width, equal-height columns. */
  layout?: 'inline' | 'grid';
  /** Optional row rendered below the filters (e.g. active filter chips). */
  footer?: React.ReactNode;
}

export const DataTableToolbar: React.FC<DataTableToolbarProps> = ({
  search,
  onSearchChange,
  searchPlaceholder = 'Search...',
  hasActiveFilters,
  onClearAll,
  onClearFiltersOnly,
  activeFilterCount = 0,
  children,
  actions,
  layout = 'inline',
  footer,
}) => {
  const showClearAll = hasActiveFilters || Boolean(search);

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        mb: 2.5,
        borderRadius: 2,
        bgcolor: 'background.paper',
      }}
    >
      <Stack spacing={1.5}>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 1.5,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 1.5,
              alignItems: 'center',
              flex: '1 1 auto',
              minWidth: 0,
            }}
          >
            <TextField
              size="small"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              sx={{ minWidth: { xs: '100%', sm: 240 }, flex: { sm: '1 1 260px' }, maxWidth: 380 }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
                endAdornment: search ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Clear search"
                      onClick={() => onSearchChange('')}
                      edge="end"
                    >
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : undefined,
              }}
            />
            {children && layout === 'inline' && (
              <Box
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 1.5,
                  alignItems: 'center',
                  flex: '1 1 auto',
                  '& > .MuiFormControl-root, & > *': {
                    width: { xs: '100%', sm: '185px !important' },
                    flex: { xs: '1 1 100%', sm: '0 0 185px' },
                  },
                }}
              >
                {children}
              </Box>
            )}
          </Box>

          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            {onClearFiltersOnly && activeFilterCount > 0 && (
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                startIcon={<FilterAltOffIcon fontSize="small" />}
                onClick={onClearFiltersOnly}
              >
                Clear Filters ({activeFilterCount})
              </Button>
            )}
            {showClearAll && (
              <Button
                size="small"
                variant="text"
                color="secondary"
                startIcon={<ClearIcon fontSize="small" />}
                onClick={onClearAll}
              >
                Clear All
              </Button>
            )}
            {actions}
          </Stack>
        </Box>

        {children && layout === 'grid' && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: {
                xs: '1fr',
                sm: 'repeat(2, minmax(0, 1fr))',
                md: 'repeat(auto-fit, minmax(170px, 1fr))',
              },
              gap: 1.5,
              alignItems: 'start',
              pt: 0.5,
              // Every control in the grid uses the same 40px height.
              '& .MuiInputBase-root': { height: 40 },
            }}
          >
            {children}
          </Box>
        )}

        {footer}
      </Stack>
    </Paper>
  );
};
