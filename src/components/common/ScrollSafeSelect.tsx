"use client";

import * as React from "react";
import MuiSelect, { type SelectProps } from "@mui/material/Select";

const MENU_PAPER_MARKER = "data-gerdalo-scrollsafe-menu";

export type ScrollSafeSelectProps = SelectProps;

export type { SelectChangeEvent } from "@mui/material/Select";

function mergeScrollSafeMenuProps(menuProps: SelectProps["MenuProps"] | undefined): SelectProps["MenuProps"] {
  return {
    disableScrollLock: true,
    ...menuProps,
    PaperProps: {
      [MENU_PAPER_MARKER]: "",
      ...menuProps?.PaperProps,
    },
  };
}

const ScrollSafeSelectInner = React.forwardRef(function ScrollSafeSelectInner(props: ScrollSafeSelectProps, ref) {
  const { MenuProps: menuPropsProp, open: openProp, defaultOpen, onOpen, onClose, native, ...rest } = props;

  if (native) {
    return <MuiSelect ref={ref} {...props} />;
  }

  const isControlled = openProp !== undefined;
  const [internalOpen, setInternalOpen] = React.useState(() => Boolean(defaultOpen));

  const open = isControlled ? Boolean(openProp) : internalOpen;

  React.useEffect(() => {
    const onScroll = (e: Event) => {
      const t = e.target;
      if (t instanceof Element && t.closest(`[${MENU_PAPER_MARKER}]`)) return;
      if (!open) return;
      if (isControlled) {
        onClose?.({} as React.SyntheticEvent<Element, Event>);
      } else {
        setInternalOpen(false);
      }
    };

    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [open, isControlled, onClose]);

  const handleOpen = (event: React.SyntheticEvent) => {
    if (!isControlled) setInternalOpen(true);
    onOpen?.(event);
  };

  const handleClose = (event: React.SyntheticEvent) => {
    if (!isControlled) setInternalOpen(false);
    onClose?.(event);
  };

  return (
    <MuiSelect
      ref={ref}
      {...rest}
      open={open}
      onOpen={handleOpen}
      onClose={handleClose}
      MenuProps={mergeScrollSafeMenuProps(menuPropsProp)}
    />
  );
});

(ScrollSafeSelectInner as { muiName?: string }).muiName = (MuiSelect as { muiName: string }).muiName;

export const ScrollSafeSelect = ScrollSafeSelectInner as unknown as typeof MuiSelect;
