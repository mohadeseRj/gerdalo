'use client';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { Link } from "@/i18n/routing";
import { BreadcrumbHomeIcon } from '@/components/common/BreadcrumbHomeIcon';
import Image from 'next/image';
import { useTranslations } from 'next-intl';


export default function Page() {
  const t = useTranslations('common');

  return (
    <>
      {/* Breadcrumb */}
      <div className="breadcrumb-card">
        <h5>{t('errors.internalError.title')}</h5>

        <ul className="breadcrumb">
          <li>
            <Link href="/">
              <BreadcrumbHomeIcon />
              {t('pages.dashboard')}
            </Link>
          </li>
          <li>{t('errors.internalError.title')}</li>
        </ul>
      </div>

      <Box
        className="bg-white not-found-area"
        sx={{
          px: '20px',
          py: { xs: '50px', md: '60px' },
          borderRadius: '7px',
          mb: '25px',
        }}>
        <Box className="not-found-content text-center ml-auto mr-auto">
          <Box mb="20px">
            <Image src="/images/internal-error.webp" alt={t('app.images.internalError')} width={280} height={200} />
          </Box>

          <Typography
            variant="h4"
            sx={{
              fontSize: '21px',
              fontWeight: '700',
              mb: '13px',
              lineHeight: '1.4',
            }}>
            {t('errors.internalError.description')}
          </Typography>

          <Typography sx={{ lineHight: '1.7', mb: '30px' }}>{t('common.reassurance')}</Typography>
          <Link href="/">
            <Button
              sx={{
                bgcolor: 'primary.main',
                textTransform: 'capitalize',
                borderRadius: '6px',
                fontWeight: '500',
                fontSize: '16px',
                padding: '12px 23px',
                color: '#fff !important',
                boxShadow: 'none',
                display: 'inline-block',
              }}>
              {t('errors.internalError.buttonText')}
            </Button>
          </Link>
        </Box>
      </Box>
    </>
  );
}
