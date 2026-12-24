export interface MegaMenuServiceLink {
  label: string;
  to: string;
}

export interface MegaMenuCategory {
  id: string;
  label: string;
  services: MegaMenuServiceLink[];
  featured?: MegaMenuFeatured;
}

export interface MegaMenuFeatured {
  eyebrow: string;
  headingLine1: string;
  headingHighlight: string;
  description: string;
  ctaLabel: string;
  ctaTo: string;
}

export interface MegaMenuConfig {
  id: "who-we-are" | "employer-solutions";
  triggerLabel: string;
  ariaLabel: string;
  categories: MegaMenuCategory[];
  featured: MegaMenuFeatured;
}

export interface NavDropdownItem {
  label: string;
  description?: string;
  to: string;
}

export interface AuthMenuItem {
  label: string;
  description: string;
  to: string;
  icon: "candidate" | "institution";
}

export const JOBS_MENU_ITEMS: NavDropdownItem[] = [
  {
    label: "Teaching Jobs",
    to: "/teaching-jobs",
  },
  {
    label: "Non-Teaching Jobs",
    to: "/non-teaching-jobs",
  },
  {
    label: "Leadership Jobs",
    to: "/leadership-jobs",
  },
];

export const ABOUT_MENU_ITEMS: NavDropdownItem[] = [
  {
    label: "Our Story",
    to: "/about",
  },
];

export const CONTACT_MENU_ITEMS: NavDropdownItem[] = [
  {
    label: "Contact Us",
    to: "/contact",
  },
  {
    label: "Help & Support",
    to: "/contact",
  },
];

export const WHO_WE_ARE_MEGA_MENU: MegaMenuConfig = {
  id: "who-we-are",
  triggerLabel: "Who we are",
  ariaLabel: "Who we are mega menu",
  categories: [
    {
      id: "purpose-values",
      label: "Purpose & Values",
      services: [
        { label: "What we believe in", to: "/about" },
        { label: "Our Vision & Mission", to: "/about" },
        { label: "Core Values", to: "/about" },
      ],
    },
    {
      id: "leadership-team",
      label: "Leadership Team",
      services: [
        { label: "Leadership Team", to: "/about" },
        { label: "Executive Leadership", to: "/about" },
        { label: "Our Approach", to: "/about" },
      ],
    },
  ],
  featured: {
    eyebrow: "Featured",
    headingLine1: "WHAT'S NEXT",
    headingHighlight: "FOR EDUCATION?",
    description:
      "We partner with institutions to build stronger teams, smarter systems, and the future of learning.",
    ctaLabel: "Discover our approach",
    ctaTo: "/about",
  },
};

export const EMPLOYER_SOLUTIONS_MEGA_MENU: MegaMenuConfig = {
  id: "employer-solutions",
  triggerLabel: "Employer Solutions",
  ariaLabel: "Employer Solutions mega menu",
  categories: [
    {
      id: "consulting",
      label: "Consulting",
      services: [
        { label: "All Services", to: "/institutions" },
        { label: "Leadership Recruitment", to: "/leadership-jobs" },
        { label: "Teacher Placement", to: "/teaching-jobs" },
        { label: "School Setup & Affiliation", to: "/institutions#consultation-form" },
        { label: "Branding & Marketing", to: "/institutions#consultation-form" },
      ],
      featured: {
        eyebrow: "Featured Service",
        headingLine1: "School Setup &",
        headingHighlight: "Affiliation",
        description:
          "End-to-end solutions to establish and scale CBSE, ICSE, State Board, and International Schools with complete compliance and documentation support.",
        ctaLabel: "Explore services",
        ctaTo: "/institutions",
      },
    },
    {
      id: "technology",
      label: "Technology",
      services: [
        { label: "ERP Implementation", to: "/institutions#consultation-form" },
        { label: "HRMS Solutions", to: "/institutions#consultation-form" },
        { label: "Digital Classrooms", to: "/institutions#consultation-form" },
        { label: "Digital Transformation", to: "/institutions#consultation-form" },
      ],
      featured: {
        eyebrow: "Featured Service",
        headingLine1: "Digital",
        headingHighlight: "Transformation",
        description:
          "Streamline your institutional operations with intelligent systems built for modern education.",
        ctaLabel: "Explore solution",
        ctaTo: "/institutions#consultation-form",
      },
    },
  ],
  featured: {
    eyebrow: "Featured Service",
    headingLine1: "Digital",
    headingHighlight: "Transformation",
    description:
      "Streamline your institutional operations with intelligent systems built for modern education.",
    ctaLabel: "Explore solution",
    ctaTo: "/institutions#consultation-form",
  },
};

export const LOGIN_MENU_ITEMS: AuthMenuItem[] = [
  {
    label: "Candidate Login",
    description: "Access your educator dashboard & applications",
    to: "/candidate/login",
    icon: "candidate",
  },
  {
    label: "Institution Login",
    description: "Manage vacancies, applicants & hiring",
    to: "/employer/login",
    icon: "institution",
  },
];

export const REGISTER_MENU_ITEMS: AuthMenuItem[] = [
  {
    label: "For Educator",
    description: "Explore teaching & education opportunities",
    to: "/candidate/register",
    icon: "candidate",
  },
  {
    label: "For Institution",
    description: "Hire verified educators & build your institution",
    to: "/employer/register",
    icon: "institution",
  },
];
