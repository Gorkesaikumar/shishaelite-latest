import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Building2,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  User as UserIcon,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";
import { useAuth } from "@/app/providers/AuthProvider";
import { MegaMenuPanel } from "./MegaMenuPanel";
import {
  ABOUT_MENU_ITEMS,
  CONTACT_MENU_ITEMS,
  EMPLOYER_SOLUTIONS_MEGA_MENU,
  JOBS_MENU_ITEMS,
  LOGIN_MENU_ITEMS,
  REGISTER_MENU_ITEMS,
  WHO_WE_ARE_MEGA_MENU,
  type MegaMenuConfig,
} from "./megaMenuData";

type DesktopMenuKey =
  | "jobs"
  | "who-we-are"
  | "employer-solutions"
  | "about"
  | "contact"
  | "login"
  | "register"
  | null;
type MobileSectionKey = DesktopMenuKey;

const MEGA_MENUS: Record<"who-we-are" | "employer-solutions", MegaMenuConfig> = {
  "who-we-are": WHO_WE_ARE_MEGA_MENU,
  "employer-solutions": EMPLOYER_SOLUTIONS_MEGA_MENU,
};

export function Navbar() {
  const [openMenu, setOpenMenu] = useState<DesktopMenuKey>(null);
  const [activeCategories, setActiveCategories] = useState<
    Record<"who-we-are" | "employer-solutions", string>
  >({
    "who-we-are": WHO_WE_ARE_MEGA_MENU.categories[0].id,
    "employer-solutions": EMPLOYER_SOLUTIONS_MEGA_MENU.categories[0].id,
  });
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [mobileExpanded, setMobileExpanded] = useState<MobileSectionKey>(null);
  const [mobileCategory, setMobileCategory] = useState<
    Record<"who-we-are" | "employer-solutions", string>
  >({
    "who-we-are": WHO_WE_ARE_MEGA_MENU.categories[0].id,
    "employer-solutions": EMPLOYER_SOLUTIONS_MEGA_MENU.categories[0].id,
  });

  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const headerRef = useRef<HTMLElement>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dashboardPath = user
    ? user.role === "CANDIDATE"
      ? "/candidate/dashboard"
      : user.role === "EMPLOYER_OWNER" || user.role === "EMPLOYER_RECRUITER"
        ? "/employer/dashboard"
        : "/admin/dashboard"
    : "/candidate/login";

  const clearCloseTimer = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const openDesktopMenu = (menu: Exclude<DesktopMenuKey, null>) => {
    clearCloseTimer();
    setOpenMenu(menu);
  };

  const scheduleDesktopClose = () => {
    clearCloseTimer();
    closeTimeoutRef.current = setTimeout(() => {
      setOpenMenu(null);
    }, 120);
  };

  const closeAllMenus = () => {
    clearCloseTimer();
    setOpenMenu(null);
    setIsMobileOpen(false);
    setMobileExpanded(null);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeAllMenus();
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        clearCloseTimer();
        setOpenMenu(null);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      clearCloseTimer();
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    closeAllMenus();
  }, [location.pathname, location.hash]);

  const goHome = () => {
    closeAllMenus();
    if (window.location.pathname === "/") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleLogout = async () => {
    await logout();
    closeAllMenus();
    navigate("/");
  };

  const activeMegaMenu =
    openMenu === "who-we-are" || openMenu === "employer-solutions"
      ? MEGA_MENUS[openMenu]
      : null;

  const isJobsActive =
    openMenu === "jobs" ||
    location.pathname === "/teaching-jobs" ||
    location.pathname === "/non-teaching-jobs" ||
    location.pathname === "/leadership-jobs";
  const isWhoWeAreActive = openMenu === "who-we-are";
  const isEmployerSolutionsActive =
    openMenu === "employer-solutions" ||
    location.pathname === "/institutions" ||
    location.pathname === "/for-schools";
  const isCareersActive = location.pathname === "/jobs";
  const isAboutActive = openMenu === "about" || location.pathname === "/about";
  const isContactActive = openMenu === "contact" || location.pathname === "/contact";

  return (
    <header
      ref={headerRef}
      onMouseLeave={scheduleDesktopClose}
      onMouseEnter={clearCloseTimer}
      className="sticky top-0 z-[9999] w-full bg-white shadow-sm"
    >
      <div className="mx-auto flex h-[92px] w-full max-w-[1500px] items-center justify-between gap-3 px-4 lg:gap-4 lg:px-6 xl:px-10">
        {/* 1. LEFT: ShikshaElite Logo */}
        <Link
          to="/"
          onClick={goHome}
          className="shrink-0 text-[26px] font-extrabold leading-none tracking-[-1.5px] text-[#0B1F50] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-4 xl:text-[30px]"
        >
          Shiksha<span className="text-[#F4B400]">Elite</span>
        </Link>

        {/* CENTER: Primary Navigation (Jobs | Who we are | Employer Solutions | Educator Careers | About Us | Contact) */}
        <nav
          className="hidden flex-1 items-center justify-center gap-3.5 lg:flex xl:gap-6 2xl:gap-7"
          aria-label="Main navigation"
        >
          {/* 1. Jobs Dropdown */}
          <div
            className="relative flex h-[92px] items-center"
            onMouseEnter={() => openDesktopMenu("jobs")}
          >
            <button
              type="button"
              aria-expanded={openMenu === "jobs"}
              aria-haspopup="menu"
              onClick={() => setOpenMenu((cur) => (cur === "jobs" ? null : "jobs"))}
              className={`flex cursor-pointer items-center gap-1 whitespace-nowrap py-2 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-4 xl:text-[14px] ${
                isJobsActive ? "text-[#F4B400]" : "text-[#0B1F50] hover:text-[#F4B400]"
              }`}
            >
              <span>Jobs</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  openMenu === "jobs" ? "rotate-180" : ""
                }`}
                strokeWidth={2}
              />
            </button>

            {openMenu === "jobs" && (
              <div className="absolute left-0 top-[76px] z-[9999] pt-2">
                <div
                  role="menu"
                  aria-label="Jobs options"
                  className="w-56 border border-gray-200 bg-white p-2 shadow-2xl"
                >
                  {JOBS_MENU_ITEMS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      role="menuitem"
                      onClick={closeAllMenus}
                      className="block px-3.5 py-2.5 text-sm font-semibold text-[#0B1F50] transition-colors duration-150 hover:bg-[#F5F7FA] hover:text-[#F4B400] focus-visible:bg-[#F5F7FA] focus-visible:text-[#F4B400] focus-visible:outline-none"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 2. Who we are */}
          <div
            className="flex h-[92px] items-center"
            onMouseEnter={() => openDesktopMenu("who-we-are")}
          >
            <button
              type="button"
              aria-expanded={openMenu === "who-we-are"}
              aria-controls="who-we-are-mega-menu"
              aria-haspopup="true"
              onClick={() =>
                setOpenMenu((cur) => (cur === "who-we-are" ? null : "who-we-are"))
              }
              className={`flex cursor-pointer items-center gap-1 whitespace-nowrap py-2 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-4 xl:text-[14px] ${
                isWhoWeAreActive
                  ? "text-[#F4B400]"
                  : "text-[#0B1F50] hover:text-[#F4B400]"
              }`}
            >
              <span>Who we are</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  openMenu === "who-we-are" ? "rotate-180" : ""
                }`}
                strokeWidth={2}
              />
            </button>
          </div>

          {/* 3. Employer Solutions */}
          <div
            className="flex h-[92px] items-center"
            onMouseEnter={() => openDesktopMenu("employer-solutions")}
          >
            <button
              type="button"
              aria-expanded={openMenu === "employer-solutions"}
              aria-controls="employer-solutions-mega-menu"
              aria-haspopup="true"
              onClick={() =>
                setOpenMenu((cur) =>
                  cur === "employer-solutions" ? null : "employer-solutions"
                )
              }
              className={`flex cursor-pointer items-center gap-1 whitespace-nowrap py-2 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-4 xl:text-[14px] ${
                isEmployerSolutionsActive
                  ? "text-[#F4B400]"
                  : "text-[#0B1F50] hover:text-[#F4B400]"
              }`}
            >
              <span>Employer Solutions</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  openMenu === "employer-solutions" ? "rotate-180" : ""
                }`}
                strokeWidth={2}
              />
            </button>
          </div>

          {/* 4. Educator Careers */}
          <Link
            to="/jobs"
            onMouseEnter={() => openMenu && setOpenMenu(null)}
            onClick={closeAllMenus}
            className={`whitespace-nowrap py-2 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-4 xl:text-[14px] ${
              isCareersActive ? "text-[#F4B400]" : "text-[#0B1F50] hover:text-[#F4B400]"
            }`}
          >
            Educator Careers
          </Link>

          {/* 5. About Us Dropdown */}
          <div
            className="relative flex h-[92px] items-center"
            onMouseEnter={() => openDesktopMenu("about")}
          >
            <button
              type="button"
              aria-expanded={openMenu === "about"}
              aria-haspopup="menu"
              onClick={() => setOpenMenu((cur) => (cur === "about" ? null : "about"))}
              className={`flex cursor-pointer items-center gap-1 whitespace-nowrap py-2 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-4 xl:text-[14px] ${
                isAboutActive ? "text-[#F4B400]" : "text-[#0B1F50] hover:text-[#F4B400]"
              }`}
            >
              <span>About Us</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  openMenu === "about" ? "rotate-180" : ""
                }`}
                strokeWidth={2}
              />
            </button>

            {openMenu === "about" && (
              <div className="absolute left-0 top-[76px] z-[9999] pt-2">
                <div
                  role="menu"
                  aria-label="About Us options"
                  className="w-52 border border-gray-200 bg-white p-2 shadow-2xl"
                >
                  {ABOUT_MENU_ITEMS.map((item) => (
                    <Link
                      key={item.label}
                      to={item.to}
                      role="menuitem"
                      onClick={closeAllMenus}
                      className="block px-3.5 py-2.5 text-sm font-semibold text-[#0B1F50] transition-colors duration-150 hover:bg-[#F5F7FA] hover:text-[#F4B400] focus-visible:bg-[#F5F7FA] focus-visible:text-[#F4B400] focus-visible:outline-none"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 6. Contact Dropdown */}
          <div
            className="relative flex h-[92px] items-center"
            onMouseEnter={() => openDesktopMenu("contact")}
          >
            <button
              type="button"
              aria-expanded={openMenu === "contact"}
              aria-haspopup="menu"
              onClick={() => setOpenMenu((cur) => (cur === "contact" ? null : "contact"))}
              className={`flex cursor-pointer items-center gap-1 whitespace-nowrap py-2 text-[13px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-4 xl:text-[14px] ${
                isContactActive ? "text-[#F4B400]" : "text-[#0B1F50] hover:text-[#F4B400]"
              }`}
            >
              <span>Contact</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  openMenu === "contact" ? "rotate-180" : ""
                }`}
                strokeWidth={2}
              />
            </button>

            {openMenu === "contact" && (
              <div className="absolute right-0 top-[76px] z-[9999] pt-2">
                <div
                  role="menu"
                  aria-label="Contact options"
                  className="w-52 border border-gray-200 bg-white p-2 shadow-2xl"
                >
                  {CONTACT_MENU_ITEMS.map((item) => (
                    <Link
                      key={item.label}
                      to={item.to}
                      role="menuitem"
                      onClick={closeAllMenus}
                      className="block px-3.5 py-2.5 text-sm font-semibold text-[#0B1F50] transition-colors duration-150 hover:bg-[#F5F7FA] hover:text-[#F4B400] focus-visible:bg-[#F5F7FA] focus-visible:text-[#F4B400] focus-visible:outline-none"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        </nav>

        {/* 7–9. RIGHT: Search | LOGIN | REGISTER */}
        <div className="hidden shrink-0 items-center gap-2.5 lg:flex xl:gap-4">
          {/* 7. Search */}
          <Link
            to="/jobs"
            onMouseEnter={() => openMenu && setOpenMenu(null)}
            onClick={closeAllMenus}
            className="flex items-center gap-1.5 whitespace-nowrap py-2 text-[13px] font-semibold text-[#0B1F50] transition-colors duration-150 hover:text-[#F4B400] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-4 xl:text-[14px]"
          >
            <Search className="h-[17px] w-[17px]" strokeWidth={2} />
            <span>Search</span>
          </Link>

          {user ? (
            <div className="flex items-center gap-2.5">
              <Link
                to={dashboardPath}
                onClick={closeAllMenus}
                className="flex h-[40px] items-center gap-2 border border-[#0B1F50] bg-white px-4 text-[13px] font-bold text-[#0B1F50] transition-colors duration-150 hover:border-[#F4B400] hover:bg-[#F4B400] hover:text-[#0B1F50] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-2"
              >
                <UserIcon className="h-4 w-4" strokeWidth={2} />
                <span>{user.full_name.split(" ")[0]}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                title="Sign out"
                className="flex h-[40px] w-[40px] cursor-pointer items-center justify-center border border-gray-300 text-[#0B1F50] transition-colors duration-150 hover:border-[#F4B400] hover:bg-[#F4B400] hover:text-[#0B1F50] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-2"
              >
                <LogOut className="h-4 w-4" strokeWidth={2} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              {/* LOGIN Dropdown */}
              <div
                className="relative"
                onMouseEnter={() => openDesktopMenu("login")}
              >
                <button
                  type="button"
                  aria-expanded={openMenu === "login"}
                  aria-haspopup="menu"
                  onClick={() => setOpenMenu((cur) => (cur === "login" ? null : "login"))}
                  className="flex h-[40px] cursor-pointer items-center gap-1.5 whitespace-nowrap border border-[#0B1F50] bg-white px-4 text-[13px] font-bold uppercase tracking-[0.04em] text-[#0B1F50] transition-colors duration-150 hover:border-[#F4B400] hover:bg-[#F4B400] hover:text-[#0B1F50] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-2"
                >
                  <span>Login</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      openMenu === "login" ? "rotate-180" : ""
                    }`}
                    strokeWidth={2.25}
                  />
                </button>

                {openMenu === "login" && (
                  <div className="absolute right-0 top-full z-[9999] pt-2">
                    <div
                      role="menu"
                      aria-label="Login options"
                      className="w-72 border border-gray-200 bg-white p-2 shadow-2xl transition-all duration-150"
                    >
                      <p className="px-3.5 pb-1.5 pt-2 text-[11px] font-bold uppercase tracking-[0.16em] text-gray-400">
                        Login As
                      </p>
                      {LOGIN_MENU_ITEMS.map((item) => {
                        const Icon = item.icon === "candidate" ? UserRound : Building2;
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            role="menuitem"
                            onClick={closeAllMenus}
                            className="group flex items-start gap-3 px-3.5 py-3 transition-colors duration-150 hover:bg-[#F5F7FA] focus-visible:bg-[#F5F7FA] focus-visible:outline-none"
                          >
                            <Icon
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F50] transition-colors group-hover:text-[#F4B400]"
                              strokeWidth={2}
                            />
                            <span>
                              <span className="block text-sm font-semibold text-[#0B1F50] transition-colors group-hover:text-[#F4B400]">
                                {item.label}
                              </span>
                              <span className="mt-0.5 block text-xs font-normal text-[#6A7282]">
                                {item.description}
                              </span>
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* REGISTER Dropdown */}
              <div
                className="relative"
                onMouseEnter={() => openDesktopMenu("register")}
              >
                <button
                  type="button"
                  aria-expanded={openMenu === "register"}
                  aria-haspopup="menu"
                  onClick={() =>
                    setOpenMenu((cur) => (cur === "register" ? null : "register"))
                  }
                  className="flex h-[40px] cursor-pointer items-center gap-1.5 whitespace-nowrap bg-[#0B1F50] px-4 text-[13px] font-bold uppercase tracking-[0.04em] text-white transition-colors duration-150 hover:bg-[#F4B400] hover:text-[#0B1F50] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] focus-visible:ring-offset-2"
                >
                  <span>Register</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      openMenu === "register" ? "rotate-180" : ""
                    }`}
                    strokeWidth={2.25}
                  />
                </button>

                {openMenu === "register" && (
                  <div className="absolute right-0 top-full z-[9999] pt-2">
                    <div
                      role="menu"
                      aria-label="Register options"
                      className="w-72 border border-gray-200 bg-white p-2 shadow-2xl transition-all duration-150"
                    >
                      <p className="px-3.5 pb-1.5 pt-2 text-[11px] font-bold uppercase tracking-[0.16em] text-gray-400">
                        Register As
                      </p>
                      {REGISTER_MENU_ITEMS.map((item) => {
                        const Icon = item.icon === "candidate" ? UserPlus : Building2;
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            role="menuitem"
                            onClick={closeAllMenus}
                            className="group flex items-start gap-3 px-3.5 py-3 transition-colors duration-150 hover:bg-[#F5F7FA] focus-visible:bg-[#F5F7FA] focus-visible:outline-none"
                          >
                            <Icon
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F50] transition-colors group-hover:text-[#F4B400]"
                              strokeWidth={2}
                            />
                            <span>
                              <span className="block text-sm font-semibold text-[#0B1F50] transition-colors group-hover:text-[#F4B400]">
                                {item.label}
                              </span>
                              <span className="mt-0.5 block text-xs font-normal text-[#6A7282]">
                                {item.description}
                              </span>
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* MOBILE / TABLET HAMBURGER */}
        <button
          type="button"
          onClick={() => setIsMobileOpen((v) => !v)}
          className="flex h-11 w-11 cursor-pointer items-center justify-center border border-gray-200 text-[#0B1F50] transition-colors hover:border-[#F4B400] hover:text-[#F4B400] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4B400] lg:hidden"
          aria-label="Toggle menu"
          aria-expanded={isMobileOpen}
        >
          {isMobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* DESKTOP FULL-WIDTH DARK MEGA MENU (Shared parent boundary inside <header>) */}
      {activeMegaMenu && (
        <MegaMenuPanel
          config={activeMegaMenu}
          activeCategoryId={activeCategories[activeMegaMenu.id]}
          onSelectCategory={(categoryId) =>
            setActiveCategories((prev) => ({
              ...prev,
              [activeMegaMenu.id]: categoryId,
            }))
          }
          onNavigate={closeAllMenus}
        />
      )}

      {/* MOBILE / TABLET DRAWER */}
      {isMobileOpen && (
        <div className="max-h-[calc(100vh-92px)] overflow-y-auto border-t border-gray-200 bg-white lg:hidden">
          <nav className="space-y-1 px-5 py-5" aria-label="Mobile navigation">
            {/* Mobile Jobs accordion */}
            <div className="border-b border-gray-100">
              <button
                type="button"
                aria-expanded={mobileExpanded === "jobs"}
                onClick={() =>
                  setMobileExpanded((cur) => (cur === "jobs" ? null : "jobs"))
                }
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-4 py-3 text-[15px] font-semibold text-[#0B1F50] hover:bg-[#F5F7FA]"
              >
                <span>Jobs</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    mobileExpanded === "jobs" ? "rotate-180" : ""
                  }`}
                />
              </button>
              {mobileExpanded === "jobs" && (
                <div className="bg-[#F5F7FA] px-4 py-2">
                  {JOBS_MENU_ITEMS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={closeAllMenus}
                      className="flex min-h-[44px] items-center px-2 text-sm font-semibold text-[#0B1F50] hover:text-[#F4B400]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {(["who-we-are", "employer-solutions"] as const).map((menuKey) => {
              const config = MEGA_MENUS[menuKey];
              const expanded = mobileExpanded === menuKey;
              const selectedCatId = mobileCategory[menuKey];
              const selectedCat =
                config.categories.find((c) => c.id === selectedCatId) ?? config.categories[0];
              const mobileFeatured = selectedCat.featured ?? config.featured;

              return (
                <div key={menuKey} className="border-b border-gray-100">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() =>
                      setMobileExpanded((cur) => (cur === menuKey ? null : menuKey))
                    }
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-4 py-3 text-[15px] font-semibold text-[#0B1F50] hover:bg-[#F5F7FA]"
                  >
                    <span>{config.triggerLabel}</span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        expanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {expanded && (
                    <div className="bg-[#050505] text-white">
                      <div className="flex border-b border-white/10">
                        {config.categories.map((cat) => {
                          const active = cat.id === selectedCat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() =>
                                setMobileCategory((prev) => ({
                                  ...prev,
                                  [menuKey]: cat.id,
                                }))
                              }
                              className={`flex-1 cursor-pointer border-b-2 px-4 py-3.5 text-xs font-bold uppercase tracking-widest transition-colors ${
                                active
                                  ? "border-[#F4B400] bg-[#071B4D] text-[#F4B400]"
                                  : "border-transparent text-[#99A1AF] hover:text-white"
                              }`}
                            >
                              {cat.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="space-y-1 px-5 py-4">
                        {selectedCat.services.map((service) => (
                          <Link
                            key={`${selectedCat.id}-${service.label}`}
                            to={service.to}
                            onClick={closeAllMenus}
                            className="flex min-h-[44px] items-center text-[15px] font-light text-[#D1D5DC] transition-colors hover:text-[#F4B400]"
                          >
                            {service.label}
                          </Link>
                        ))}
                      </div>

                      <div className="border-t border-white/10 px-5 py-5">
                        <p className="text-[10px] font-bold uppercase tracking-[3px] text-[#F4B400]">
                          {mobileFeatured.eyebrow}
                        </p>
                        <p className="mt-2 text-lg font-light text-white">
                          {mobileFeatured.headingLine1}{" "}
                          <span className="text-[#F4B400]">{mobileFeatured.headingHighlight}</span>
                        </p>
                        <p className="mt-2 text-xs leading-5 text-[#99A1AF]">
                          {mobileFeatured.description}
                        </p>
                        <Link
                          to={mobileFeatured.ctaTo}
                          onClick={closeAllMenus}
                          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#F4B400]"
                        >
                          {mobileFeatured.ctaLabel} →
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            <Link
              to="/jobs"
              onClick={closeAllMenus}
              className="flex min-h-[48px] items-center border-b border-gray-100 px-4 py-3 text-[15px] font-semibold text-[#0B1F50] hover:bg-[#F5F7FA]"
            >
              Educator Careers
            </Link>

            {/* Mobile About Us accordion */}
            <div className="border-b border-gray-100">
              <button
                type="button"
                aria-expanded={mobileExpanded === "about"}
                onClick={() =>
                  setMobileExpanded((cur) => (cur === "about" ? null : "about"))
                }
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-4 py-3 text-[15px] font-semibold text-[#0B1F50] hover:bg-[#F5F7FA]"
              >
                <span>About Us</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    mobileExpanded === "about" ? "rotate-180" : ""
                  }`}
                />
              </button>
              {mobileExpanded === "about" && (
                <div className="bg-[#F5F7FA] px-4 py-2">
                  {ABOUT_MENU_ITEMS.map((item) => (
                    <Link
                      key={item.label}
                      to={item.to}
                      onClick={closeAllMenus}
                      className="flex min-h-[44px] items-center px-2 text-sm font-semibold text-[#0B1F50] hover:text-[#F4B400]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* Mobile Contact accordion */}
            <div className="border-b border-gray-100">
              <button
                type="button"
                aria-expanded={mobileExpanded === "contact"}
                onClick={() =>
                  setMobileExpanded((cur) => (cur === "contact" ? null : "contact"))
                }
                className="flex min-h-[48px] w-full cursor-pointer items-center justify-between px-4 py-3 text-[15px] font-semibold text-[#0B1F50] hover:bg-[#F5F7FA]"
              >
                <span>Contact</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    mobileExpanded === "contact" ? "rotate-180" : ""
                  }`}
                />
              </button>
              {mobileExpanded === "contact" && (
                <div className="bg-[#F5F7FA] px-4 py-2">
                  {CONTACT_MENU_ITEMS.map((item) => (
                    <Link
                      key={item.label}
                      to={item.to}
                      onClick={closeAllMenus}
                      className="flex min-h-[44px] items-center px-2 text-sm font-semibold text-[#0B1F50] hover:text-[#F4B400]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <Link
              to="/jobs"
              onClick={closeAllMenus}
              className="flex min-h-[48px] items-center gap-2 border-b border-gray-100 px-4 py-3 text-[15px] font-semibold text-[#0B1F50] hover:bg-[#F5F7FA]"
            >
              <Search className="h-4 w-4" strokeWidth={2} />
              Search
            </Link>

            {user ? (
              <div className="mt-3 flex items-center gap-3 px-4 pt-2">
                <Link
                  to={dashboardPath}
                  onClick={closeAllMenus}
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 border border-[#0B1F50] text-sm font-semibold text-[#0B1F50]"
                >
                  <UserIcon className="h-4 w-4" />
                  Dashboard ({user.full_name.split(" ")[0]})
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[48px] cursor-pointer items-center justify-center border border-red-200 px-4 text-sm font-semibold text-red-600"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="space-y-3 pt-4">
                {/* Mobile LOGIN accordion */}
                <div>
                  <button
                    type="button"
                    aria-expanded={mobileExpanded === "login"}
                    onClick={() =>
                      setMobileExpanded((cur) => (cur === "login" ? null : "login"))
                    }
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-between border border-[#0B1F50] bg-white px-4 py-3 text-sm font-bold uppercase tracking-[0.04em] text-[#0B1F50]"
                  >
                    <span>Login</span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        mobileExpanded === "login" ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {mobileExpanded === "login" && (
                    <div className="border border-t-0 border-gray-200 bg-white">
                      <p className="px-4 pb-1 pt-3 text-[11px] font-bold uppercase tracking-[0.16em] text-gray-400">
                        Login As
                      </p>
                      {LOGIN_MENU_ITEMS.map((item) => {
                        const Icon = item.icon === "candidate" ? UserRound : Building2;
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={closeAllMenus}
                            className="flex min-h-[44px] items-start gap-3 px-4 py-3 text-sm font-semibold text-[#0B1F50] hover:bg-gray-50"
                          >
                            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F50]" strokeWidth={2} />
                            <span>
                              <span className="block">{item.label}</span>
                              <span className="block text-xs font-normal text-gray-500">
                                {item.description}
                              </span>
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Mobile REGISTER accordion */}
                <div>
                  <button
                    type="button"
                    aria-expanded={mobileExpanded === "register"}
                    onClick={() =>
                      setMobileExpanded((cur) => (cur === "register" ? null : "register"))
                    }
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-between bg-[#0B1F50] px-4 py-3 text-sm font-bold uppercase tracking-[0.04em] text-white"
                  >
                    <span>Register</span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform duration-200 ${
                        mobileExpanded === "register" ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {mobileExpanded === "register" && (
                    <div className="border border-t-0 border-gray-200 bg-white">
                      <p className="px-4 pb-1 pt-3 text-[11px] font-bold uppercase tracking-[0.16em] text-gray-400">
                        Register As
                      </p>
                      {REGISTER_MENU_ITEMS.map((item) => {
                        const Icon = item.icon === "candidate" ? UserPlus : Building2;
                        return (
                          <Link
                            key={item.to}
                            to={item.to}
                            onClick={closeAllMenus}
                            className="flex min-h-[44px] items-start gap-3 px-4 py-3 text-sm font-semibold text-[#0B1F50] hover:bg-gray-50"
                          >
                            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F50]" strokeWidth={2} />
                            <span>
                              <span className="block">{item.label}</span>
                              <span className="block text-xs font-normal text-gray-500">
                                {item.description}
                              </span>
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
