export function accountMenu() {
  return [
    { id: "profile", href: "/account/profile/", label: "marketplaceProfile.personalInformation" },
    { id: "addresses", href: "/account/addresses/", label: "accountAddresses.title" },
    { id: "orders", href: "/account/orders/", label: "accountOrders.title" },
    { id: "favorites", href: "/account/favorites/", label: "marketplaceProfile.favorites" },
    { id: "reviews", href: "/account/reviews/", label: "accountComments.title" },
    { id: "notifications", href: "/account/notifications/", label: "marketplaceNotifications.title" },
    { id: "seller", href: "/studio/", label: "marketplaceProfile.studioMenu" },
  ] as const;
}
