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
  id: "employer-solutions";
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

export const EMPLOYER_SOLUTIONS_MEGA_MENU: MegaMenuConfig = {
  id: "employer-solutions",
  triggerLabel: "Employer Solutions",
  ariaLabel: "Employer Solutions mega menu",
  categories: [
    {
      id: "consulting",
      label: "Consulting",
      services: [
        { label: "All Services", to: "/services" },
        { label: "Leadership Recruitment", to: "/services/principal-leadership-placement" },
        { label: "Teacher Placement", to: "/services/teacher-recruitment-placement" },
        { label: "School Setup & Affiliation", to: "/services/affiliation-compliance" },
        { label: "Branding & Marketing", to: "/services/branding-marketing" },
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
        { label: "ERP Implementation", to: "/services/technology-digital-solutions" },
        { label: "HRMS Solutions", to: "/services/technology-digital-solutions" },
        { label: "Digital Classrooms", to: "/services/technology-digital-solutions" },
        { label: "Digital Transformation", to: "/services/technology-digital-solutions" },
      ],
      featured: {
        eyebrow: "Featured Service",
        headingLine1: "Digital",
        headingHighlight: "Transformation",
        description:
          "Streamline your institutional operations with intelligent systems built for modern education.",
        ctaLabel: "Explore solution",
        ctaTo: "/services/technology-digital-solutions",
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
    ctaTo: "/services/technology-digital-solutions",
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
