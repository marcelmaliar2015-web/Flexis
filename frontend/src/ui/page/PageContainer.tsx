import Box, { type BoxProps } from "@mui/material/Box";

/** Page padding 32 (desktop) / 16 (narrow) with an optional max width. */
export function PageContainer({ maxWidth = 1440, children, sx, ...rest }: BoxProps & { maxWidth?: number | "none" }) {
  return (
    <Box
      {...rest}
      sx={[
        { px: { xs: 2, md: 4 }, pt: { xs: 2.5, md: 3.5 }, pb: { xs: 4, md: 6 }, mx: "auto", width: "100%", maxWidth: maxWidth === "none" ? "none" : maxWidth },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}
