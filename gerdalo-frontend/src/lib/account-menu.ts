export function accountMenu(canSell: boolean, sellingStopped = false) {
  return [
    { id: "dashboard", href: "/account/", label: "marketplaceProfile.dashboard" },
    { id: "profile", href: "/account/profile/", label: "marketplaceProfile.personalInformation" },
    { id: "addresses", href: "/account/addresses/", label: "accountAddresses.title" },
    { id: "orders", href: "/account/orders/", label: "accountOrders.title" },
    { id: "designs", href: "/account/designs/", label: "marketplaceProfile.designs" },
    { id: "requests", href: "/account/design-requests/", label: "marketplaceProfile.requests" },
    { id: "favorites", href: "/account/favorites/", label: "marketplaceProfile.favorites" },
    { id: "reviews", href: "/account/reviews/", label: "accountComments.title" },
    { id: "notifications", href: "/account/notifications/", label: "marketplaceNotifications.title" },
    { id: "seller", href: canSell ? "/studio/" : "/designer-request/",
      label: canSell ? "marketplaceProfile.studioMenu" : "marketplaceProfile.become" },
    // A designer whose selling was stopped keeps the income page (F-364).
    ...(sellingStopped ? [{ id: "earnings", href: "/studio/earnings/", label: "marketplaceProfile.earningsMenu" } as const] : []),
  ] as const;
}
