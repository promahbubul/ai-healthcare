import SearchOffIcon from '@mui/icons-material/SearchOff';
import { Button } from '@mui/material';
import { Link } from 'react-router';

import { EmptyNote } from '@/components/common';

export function NotFoundPage() {
  return (
    <>
      <EmptyNote icon={<SearchOffIcon fontSize="large" />} title="Page not found" body="This page does not exist." />
      <Button component={Link} to="/" variant="outlined" sx={{ display: 'flex', mx: 'auto', width: 'fit-content' }}>
        Back to overview
      </Button>
    </>
  );
}
