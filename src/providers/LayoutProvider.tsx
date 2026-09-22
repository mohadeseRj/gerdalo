"use client";

import React, { ReactNode } from "react";

interface LayoutProviderProps {
  children: ReactNode;
}

const LayoutProvider: React.FC<LayoutProviderProps> = ({ children }) => {
  return (
    <>
      <div className="main-wrapper-content fullscreen-page">{children}</div>
      <div
        style={{
          position: "fixed",
          bottom: "15px",
          right: "15px",
          zIndex: "-5",
          opacity: 0,
          visibility: "hidden",
        }}
      />
    </>
  );
};

export default LayoutProvider;
