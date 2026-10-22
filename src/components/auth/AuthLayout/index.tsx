'use client';

import * as React from 'react';
import Grid from '@mui/material/Grid';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Image from 'next/image';
import SiteLogo from '@/components/website/SiteLogo';
import { BORDER, INK, MUTED, radii, SOFT, softShadow, WHITE } from '@/components/website/GerdaloUI';

const HERO_READABILITY_IMAGE_FILTER = 'brightness(0.88) contrast(1.1) saturate(0.85)';

const HERO_READABILITY_GRADIENT =
  'linear-gradient(180deg, rgba(212,236,224,0.97) 0%, rgba(200,230,215,0.94) 12%, rgba(188,223,204,0.88) 28%, rgba(168,212,190,0.62) 54%, rgba(102,181,154,0.26) 82%, rgba(25,55,48,0.08) 100%)';

interface AuthLayoutProps {
  imageSrc: string;
  imageAlt: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
  wrapperPadding?: number | string | { xs?: number | string; sm?: number | string; md?: number | string; lg?: number | string };
  heroOverlay?: React.ReactNode;
  mobileHero?: React.ReactNode;
  lightenHeroImage?: boolean;
}

const AuthLayout: React.FC<AuthLayoutProps> = ({
  imageSrc,
  imageAlt,
  title,
  description = '',
  children,
  className = 'auth-main-wrapper',
  wrapperPadding = { xs: 3, sm: 5, md: 7.5 },
  heroOverlay,
  mobileHero,
  lightenHeroImage = false,
}) => {
  return (
    <Box
      className={className}
      sx={{
        py:
          typeof wrapperPadding === "object"
            ? { ...wrapperPadding, xs: 0 }
            : { xs: 0, md: wrapperPadding },
        bgcolor: { xs: SOFT, md: 'transparent' },
        minHeight: { xs: '100%', md: 'auto' },
      }}>
      <Box
        sx={{
          display: { xs: 'block', md: 'none' },
          position: 'relative',
          height: { xs: 168, sm: 200 },
          overflow: 'hidden',
        }}>
        <Image
          src={imageSrc}
          alt={imageAlt}
          fill
          priority
          sizes="100vw"
          style={{ objectFit: 'cover' }}
        />
        <Box
          className="auth-mobile-fade"
          sx={{
            pointerEvents: "none",
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(180deg, rgba(250,245,234,0.15) 0%, rgba(250,245,234,0.55) 55%, rgba(250,245,234,1) 100%)",
          }}
        />
        {mobileHero ? (
          <Box sx={{ position: 'relative', zIndex: 1, p: 2.5 }}>{mobileHero}</Box>
        ) : null}
      </Box>

      <Box
        sx={{
          maxWidth: { xs: '100%', sm: '520px', md: '1100px', lg: '1200px' },
          width: '100%',
          mx: 'auto',
          px: { xs: 2, sm: 3, md: 1.5 },
          mt: { xs: -6, sm: -7, md: 0 },
          pb: { xs: 4, md: 0 },
          position: 'relative',
          zIndex: 1,
        }}>
        <Grid container alignItems={heroOverlay ? 'flex-start' : 'center'} columnSpacing={{ xs: 1, sm: 2, md: 4, lg: 5 }}>
          <Grid size={{ xs: 12, md: 6, lg: 6 }} sx={{ display: { xs: 'none', md: 'block' } }}>
            <Box
              sx={{
                position: 'relative',
                borderRadius: '24px',
                overflow: 'hidden',
                maxWidth: 646,
              }}>
              <Image
                src={imageSrc}
                alt={imageAlt}
                width={646}
                height={804}
                quality={100}
                style={{
                  borderRadius: '24px',
                  display: 'block',
                  width: '100%',
                  height: 'auto',
                  ...(lightenHeroImage ? { filter: HERO_READABILITY_IMAGE_FILTER } : {}),
                }}
              />
              {lightenHeroImage ? (
                <>
                  <Box
                    sx={{
                      pointerEvents: 'none',
                      position: 'absolute',
                      inset: 0,
                      borderRadius: '24px',
                      backgroundColor: 'rgba(205, 232, 218, 0.52)',
                      backdropFilter: 'blur(12px) saturate(1.25)',
                      WebkitBackdropFilter: 'blur(12px) saturate(1.25)',
                    }}
                  />
                  <Box
                    sx={{
                      pointerEvents: 'none',
                      position: 'absolute',
                      inset: 0,
                      borderRadius: '24px',
                      background: HERO_READABILITY_GRADIENT,
                    }}
                  />
                </>
              ) : null}
              {heroOverlay ? (
                <Box
                  sx={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    p: { md: 3.5, lg: 4.5 },
                    pointerEvents: 'auto',
                  }}>
                  {heroOverlay}
                </Box>
              ) : null}
            </Box>
          </Grid>

          <Grid size={{ xs: 12, md: 6, lg: 6, xl: 5 }}>
            <Box
              className="form-content"
              sx={{
                width: '100%',
                maxWidth: { xs: '100%', sm: 420, md: 480 },
                mx: 'auto',
                bgcolor: { xs: WHITE, md: 'transparent' },
                borderRadius: { xs: radii.xl, md: 0 },
                p: { xs: 2.75, sm: 3.25, md: 0 },
                boxShadow: { xs: softShadow, md: 'none' },
                border: { xs: '1px solid', md: 'none' },
                borderColor: { xs: BORDER, md: 'transparent' },
              }}>
              <Box
                className="logo"
                sx={{
                  mb: { xs: 1.75, md: '23px' },
                  display: 'flex',
                  justifyContent: { xs: 'center', md: 'flex-start' },
                }}>
                <SiteLogo imageHeight={48} />
              </Box>

              <Box
                className="title"
                sx={{
                  mb: { xs: 2.25, md: '23px' },
                  textAlign: { xs: 'center', md: 'start' },
                }}>
                <Typography
                  variant="h1"
                  className="text-black"
                  sx={{
                    fontSize: { xs: '1.375rem', sm: '1.5rem', lg: '1.75rem' },
                    mb: { xs: 0.75, md: '10px' },
                    fontWeight: 700,
                    color: INK,
                    lineHeight: 1.35,
                  }}>
                  {title}
                </Typography>

                {description ? (
                  <Typography sx={{ fontWeight: 500, fontSize: { xs: 13.5, md: 16 }, color: MUTED, lineHeight: 1.7 }}>
                    {description}
                  </Typography>
                ) : null}
              </Box>

              {children}
            </Box>
          </Grid>
        </Grid>
      </Box>
    </Box>
  );
};

export default AuthLayout;
