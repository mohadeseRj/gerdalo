export const PageUrls = {
  Authentication: {
    SignIn: "/authentication/sign-in/",
  },

  WebsiteDashboard: {
    Base: "/grdl-pnl/",
    Admins: "/grdl-pnl/admins/",
    AddAdmin: "/grdl-pnl/admins/add/",
    Blog: "/grdl-pnl/blog/",
    BlogEdit: (id: number) => `/grdl-pnl/blog/${id}/`,
    BlogCategories: "/grdl-pnl/blog/categories/",
    BlogTags: "/grdl-pnl/blog/tags/",
    BlogAuthors: "/grdl-pnl/blog/authors/",
    BlogAuthorEdit: (id: number) => `/grdl-pnl/blog/authors/${id}/`,
    BlogComments: "/grdl-pnl/blog/comments/",
    BlogCommentEdit: (id: number) => `/grdl-pnl/blog/comments/${id}/`,
    Pages: "/grdl-pnl/pages/",
    ContactForms: "/grdl-pnl/contact-forms/",
    ContactEdit: (id: number) => `/grdl-pnl/contact-forms/${id}/`,
    PageEdit: (id: number) => `/grdl-pnl/pages/${id}/`,
    SEO: "/grdl-pnl/seo/",
    SEOData: "/grdl-pnl/seo/data/",
    SEORedirects: "/grdl-pnl/seo/redirects/",
    SEOSettings: "/grdl-pnl/seo/settings/",
  },

  Website: {
    Home: "/",
    UI: "/ui/",
    About: "/about/",
    Author: (slug: string) => `/author/${slug}/`,
    /** Listing removed — points to home for legacy links. */
    Blog: "/",
    BlogList: "/blog/",
    BlogPost: (slug: string) => `/blog/${slug}/`,
    BlogCategory: (slug: string) => `/blog/category/${slug}/`,
    Contact: "/contact/",
    CookiePolicy: "/cookie-policy/",
    Products: "/products/",
    ProductCategory: (slug: string) => `/products/category/${slug}/`,
    Designers: "/designers/",
    DesignerSearch: "/designers/search/",
    Collections: "/collections/",
    Search: "/search/",
    Cart: "/cart/",
    Wishlist: "/wishlist/",
    Account: "/account/",
    Orders: "/account/orders/",
    AccountSettings: "/account/settings/",
    Studio: "/studio/",
    StudioProducts: "/studio/products/",
    StudioOrders: "/studio/orders/",
    StudioEarnings: "/studio/earnings/",
    StudioSettings: "/studio/settings/",
    /** @deprecated Use Studio */
    DesignerDashboard: "/studio/",
    /** @deprecated Use StudioProducts */
    DesignerProducts: "/studio/products/",
    /** @deprecated Use StudioOrders */
    DesignerOrders: "/studio/orders/",
    /** @deprecated Use StudioEarnings */
    DesignerEarnings: "/studio/earnings/",
    /** @deprecated Use StudioSettings */
    DesignerSettings: "/studio/settings/",
    PrivacyPolicy: "/privacy-policy/",
    Terms: "/terms/",
  },
};
