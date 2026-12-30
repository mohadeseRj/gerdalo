// Shared by the server layout and the client theme context.
export const THEME_KEY = "theme";

export const themeCookie = (mode: "dark" | "light") => `${THEME_KEY}=${mode}; path=/; max-age=31536000; samesite=lax`;

/**
 * For visitors who chose dark before the cookie existed: their choice is only in localStorage, so the
 * server drew the light page. Store the cookie and load the page again, once, before anything is shown.
 */
export const themeMigrationScript = `(function(){try{if(/(?:^|; )${THEME_KEY}=/.test(document.cookie)||localStorage.getItem("${THEME_KEY}")!=="dark")return;document.cookie="${themeCookie("dark")}";if(!/(?:^|; )${THEME_KEY}=dark/.test(document.cookie))return;var h=document.documentElement;h.classList.add("dark-theme");h.setAttribute("data-theme","dark");h.style.colorScheme="dark";h.style.visibility="hidden";location.reload();}catch(e){}})();`;
