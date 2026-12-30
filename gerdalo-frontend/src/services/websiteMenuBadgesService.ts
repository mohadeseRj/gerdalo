/**
 * Website Dashboard menu badges API.
 * GET api/{lang}/v1/website/menu-badges
 * Auth: Bearer + check-user-type:admin (same as other website admin APIs).
 */
import apiClient from "@/lib/api-client";

export interface MenuBadgesData {
  orders: number;
  design_orders: number;
  reviews: number;
  settlements: number;
  stock: number;
  designers: number;
  designs: number;
  products: number;
  contact_form: number;
  blog_comments: number;
}

export interface MenuBadgesResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: MenuBadgesData;
}

const MENU_BADGES_PATH = (locale: string) => `/${locale}/v1/website/menu-badges`;

export const websiteMenuBadgesService = {
  /** Get menu badge counts (unread contact submissions, pending blog comments). */
  async getMenuBadges(locale: string): Promise<MenuBadgesData> {
    const response = await apiClient<MenuBadgesResponse>(MENU_BADGES_PATH(locale), {
      method: "GET",
      requiresAuth: true,
    });
    return response.data ?? { contact_form: 0, blog_comments: 0, designers: 0, designs: 0, products: 0 };
  },
};
