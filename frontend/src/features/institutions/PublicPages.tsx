import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Mail, MapPin, Phone } from "lucide-react";
import { apiClient } from "@/lib/api/client";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ContentContainer,
  CTASection,
  FeatureCard,
  FeatureGrid,
  PageHero,
  PrimaryButton,
  SecondaryButton,
  SectionEyebrow,
  SectionHeading,
  ServiceCard,
} from "@/components/common/DesignSystem";

export function ForSchoolsPage() {
  return (
    <div className="bg-white">
      <PageHero
        eyebrow="For Schools & Education Employers"
        title="Hire Verified Teachers,"
        highlight="Staff & School Leaders."
        description="Publish structured education vacancies, screen qualified candidates, and coordinate interviews in one dedicated workspace built for K-12 schools, preschools, colleges, and coaching centres."
        theme="navy"
      >
        <div className="flex flex-wrap gap-4">
          <PrimaryButton to="/employer/register" variant="gold">
            Register Institution & Post a Job →
          </PrimaryButton>
          <SecondaryButton to="/login" variant="light">
            Employer Login →
          </SecondaryButton>
        </div>
      </PageHero>

      <section className="bg-[#F5F7FA] py-20 md:py-24">
        <ContentContainer>
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <SectionEyebrow label="Why Partner With Us" />
              <SectionHeading
                title="Built for"
                highlight="Educational Hiring."
                className="mt-5"
              />
            </div>
            <p className="max-w-md text-base leading-7 text-gray-600">
              Dedicated education-sector screening, multi-campus coordination, and verified talent
              acquisition.
            </p>
          </div>

          <FeatureGrid columns={3} theme="light" className="mt-12">
            <FeatureCard
              number="01"
              title="Verified Employer Trust"
              description="Every institution undergoes verification so educators apply with confidence and trust."
            />
            <FeatureCard
              number="02"
              title="Education-First Filters"
              description="Structured taxonomy across Pre-Primary, PRT, TGT, PGT, Non-Teaching, and Leadership."
            />
            <FeatureCard
              number="03"
              title="Multi-Branch Hiring"
              description="Manage multiple school campuses, authorised recruiters, and interview schedules together."
            />
          </FeatureGrid>
        </ContentContainer>
      </section>

      <CTASection
        eyebrow="One Ecosystem. Two Paths."
        title="Building stronger institutions."
        highlight="Elevating educator careers."
        description="Whether you are hiring exceptional talent or scaling your school campus, ShikshaElite connects the right people with the right possibilities."
        primaryAction={{ label: "Register Institution", to: "/employer/register" }}
        secondaryAction={{ label: "Institutional Solutions", to: "/institutions" }}
      />
    </div>
  );
}

export function InstitutionsPage() {
  const { hash } = useLocation();
  const [form, setForm] = useState({
    institution_name: "",
    contact_name: "",
    email: "",
    phone: "",
    service_area: "School Setup & CBSE/ICSE Affiliation",
    city_state: "",
    message: "",
  });
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (hash) {
      const target = document.querySelector(hash);
      target?.scrollIntoView({ behavior: "smooth" });
    }
  }, [hash]);

  const mutation = useMutation({
    mutationFn: () => apiClient.post("/institutions/inquiries/", form),
    onSuccess: () => setSent(true),
  });

  return (
    <div className="bg-white">
      <PageHero
        eyebrow="Institutional Partnership"
        title="Your Partner in Building"
        highlight="Stronger Institutions."
        description="Together, let's build institutions that inspire and futures that shine. Our Institutional Solutions division partners with promoters and school trusts on turnkey school setup, board affiliation, academic audits, and digital transformation."
        theme="black"
      />

      <section className="bg-white py-20 md:py-24">
        <ContentContainer>
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <SectionEyebrow label="Our Expertise" />
              <SectionHeading
                title="Complete"
                highlight="Educational Solutions."
                className="mt-5"
              />
            </div>
            <p className="max-w-md text-base leading-7 text-gray-600">
              End-to-end consulting for schools, colleges, and universities across India and abroad.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
            <ServiceCard
              number="01"
              title="Leadership & Faculty Placement"
              description="Connecting schools and colleges with visionary leaders, verified administrators, and dedicated teaching professionals from across India and abroad."
              to="/employer/register"
              ctaLabel="Start Hiring"
            />
            <ServiceCard
              number="02"
              title="School Setup & Affiliation"
              description="End-to-end solutions to establish and scale CBSE, ICSE, State Board, and International Schools with complete compliance and documentation support."
              to="#consultation-form"
              ctaLabel="Request Consultation"
            />
            <ServiceCard
              number="03"
              title="Institutional Operations Support"
              description="Strategic guidance, process optimization, branding, and day-to-day operational support to ensure smooth institutional functioning."
              to="#consultation-form"
              ctaLabel="Request Consultation"
            />
            <ServiceCard
              number="04"
              title="Technology & Digital Solutions"
              description="Implementing advanced ERP systems, HRMS, CRM, and digital transformation strategies for modern, data-driven educational institutions."
              to="#consultation-form"
              ctaLabel="Request Consultation"
            />
          </div>
        </ContentContainer>
      </section>

      <section id="consultation-form" className="bg-[#071B4D] py-20 text-white md:py-24">
        <ContentContainer>
          <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:items-start">
            <div>
              <SectionEyebrow label="Institutional Advisory" variant="dark" />
              <SectionHeading
                title="Request Institutional"
                highlight="Consultation."
                highlightBlock
                variant="dark"
                className="mt-5"
              />
              <p className="mt-6 max-w-lg text-base leading-8 text-blue-100/85">
                Share your institution&apos;s goals—whether launching a new campus, securing board
                affiliation, or hiring executive academic leadership.
              </p>

              <FeatureGrid columns={2} theme="navy" className="mt-10">
                <FeatureCard
                  number="01"
                  title="Turnkey School Setup"
                  description="Campus planning, regulatory readiness, and academic launch."
                  theme="navy"
                />
                <FeatureCard
                  number="02"
                  title="Board Affiliation"
                  description="CBSE, ICSE, IB & Cambridge compliance and documentation."
                  theme="navy"
                />
                <FeatureCard
                  number="03"
                  title="Leadership Search"
                  description="Principals, Directors, Deans, and Academic Heads."
                  theme="navy"
                />
                <FeatureCard
                  number="04"
                  title="ERP & Digitalization"
                  description="Modern school technology, HRMS, and admissions CRM."
                  theme="navy"
                />
              </FeatureGrid>
            </div>

            <div className="border border-white/10 bg-white p-8 text-[#071B4D] md:p-10">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F4B400]">
                Direct Inquiry
              </p>
              <h3 className="mt-2 text-2xl font-bold text-[#071B4D]">
                Schedule an Advisory Call
              </h3>

              {sent ? (
                <div className="mt-6 border-l-4 border-emerald-600 bg-emerald-50 p-5 text-sm font-medium text-emerald-900">
                  Thank you. Our institutional advisory team will contact you shortly.
                </div>
              ) : (
                <form
                  className="mt-6 space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    mutation.mutate();
                  }}
                >
                  <Input
                    required
                    placeholder="Institution / Trust Name"
                    value={form.institution_name}
                    onChange={(e) => setForm({ ...form, institution_name: e.target.value })}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      required
                      placeholder="Contact Person"
                      value={form.contact_name}
                      onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                    />
                    <Input
                      required
                      placeholder="Phone Number"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </div>
                  <Input
                    required
                    type="email"
                    placeholder="Official Email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                  <select
                    value={form.service_area}
                    onChange={(e) => setForm({ ...form, service_area: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-[#071B4D]"
                  >
                    <option>School Setup & CBSE/ICSE Affiliation</option>
                    <option>Executive Leadership Search</option>
                    <option>School ERP & Digital Transformation</option>
                    <option>Academic Audit & Curriculum Advisory</option>
                  </select>
                  <Input
                    placeholder="City & State"
                    value={form.city_state}
                    onChange={(e) => setForm({ ...form, city_state: e.target.value })}
                  />
                  <Textarea
                    required
                    placeholder="Briefly describe your institutional requirements..."
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                  />
                  <PrimaryButton
                    type="submit"
                    variant="navy"
                    className="w-full"
                    disabled={mutation.isPending}
                  >
                    {mutation.isPending ? "Submitting..." : "Submit Inquiry →"}
                  </PrimaryButton>
                </form>
              )}
            </div>
          </div>
        </ContentContainer>
      </section>
    </div>
  );
}

export function CareerResourcesPage() {
  const { data } = useQuery<{
    results: Array<{ id: string; title: string; category: string; summary: string }>;
  }>({
    queryKey: ["content", "articles"],
    queryFn: async () => (await apiClient.get("/content/articles/")).data,
  });

  const defaultGuides = [
    {
      title: "Preparing a High-Impact Teaching Demo Lesson",
      category: "Demo Lesson Guidance",
      summary:
        "Structure your 15-minute classroom demonstration around learning outcomes, board clarity, and student engagement.",
    },
    {
      title: "Structuring Your Educator CV for CBSE, ICSE & IB Schools",
      category: "CV & Resume Advice",
      summary:
        "Highlight subject specialisations, grade levels taught, curriculum boards, and co-curricular leadership clearly.",
    },
    {
      title: "Academic Leadership Interviews: Principal & Coordinator Readiness",
      category: "Interview Preparation",
      summary:
        "Prepare for questions on NEP 2020 alignment, faculty mentoring, parent communication, and school operations.",
    },
  ];

  const items = data?.results && data.results.length > 0 ? data.results : defaultGuides;

  return (
    <div className="bg-white">
      <PageHero
        eyebrow="For Educators"
        title="Guidance for Teachers,"
        highlight="Staff & School Leaders."
        description="Practical resources to help educators prepare standout demo lessons, structure academic CVs, and succeed in leadership interviews."
        theme="navy"
      />

      <section className="bg-[#F5F7FA] py-20 md:py-24">
        <ContentContainer>
          <SectionEyebrow label="Career Resources" />
          <SectionHeading
            title="Academic Career"
            highlight="Playbooks."
            className="mt-5"
          />

          <FeatureGrid columns={3} theme="light" className="mt-12">
            {items.map((item, idx) => (
              <FeatureCard
                key={idx}
                number={String(idx + 1).padStart(2, "0")}
                title={item.title}
                description={item.summary}
                meta={item.category.replace("_", " ")}
              />
            ))}
          </FeatureGrid>
        </ContentContainer>
      </section>

      <CTASection
        eyebrow="Educator Network"
        title="Ready for your next"
        highlight="academic milestone?"
        description="Explore verified opportunities across India's leading schools, colleges, and educational institutions."
        primaryAction={{ label: "Browse Education Jobs", to: "/jobs" }}
        secondaryAction={{ label: "Create Candidate Profile", to: "/candidate/register" }}
      />
    </div>
  );
}

export function AboutPage() {
  const values = [
    {
      number: "01",
      title: "Domain Expertise",
      description:
        "Deep understanding of the education ecosystem with practical on-ground experience across K-12 and higher education.",
    },
    {
      number: "02",
      title: "Trusted Network",
      description:
        "Access to a growing, verified network of academic, administrative, and institutional leadership talent.",
    },
    {
      number: "03",
      title: "Customized Solutions",
      description:
        "Solutions designed around each institution's specific curriculum, culture, and long-term goals.",
    },
    {
      number: "04",
      title: "Quality & Transparency",
      description:
        "A strong commitment to ethics, zero placement fees for candidates, and transparent execution.",
    },
  ];

  return (
    <div className="bg-white">
      <PageHero
        eyebrow="About ShikshaElite"
        title="Empowering education."
        highlight="Elevating futures."
        description="ShikshaElite is a specialist educational consulting and careers platform dedicated to teaching, non-teaching, and leadership careers across schools, preschools, colleges, universities, coaching centres, and EdTech organisations."
        theme="navy"
      />

      <section className="bg-white py-20 md:py-24">
        <ContentContainer>
          <div className="grid gap-14 lg:grid-cols-[0.85fr_1.4fr]">
            <div>
              <SectionEyebrow label="Why Partner With Us" />
              <SectionHeading
                title="The ShikshaElite"
                highlight="Advantage."
                highlightBlock
                className="mt-5"
              />
              <p className="mt-6 max-w-lg text-base leading-8 text-gray-600 md:text-lg">
                Our platform is built around verified institutions, transparent salary and location
                information, and candidate-controlled privacy through the ShikshaElite Talent
                Passport.
              </p>
              <div className="mt-8">
                <PrimaryButton to="/jobs">Explore Opportunities →</PrimaryButton>
              </div>
            </div>

            <FeatureGrid columns={2} theme="light">
              {values.map((item) => (
                <FeatureCard
                  key={item.number}
                  number={item.number}
                  title={item.title}
                  description={item.description}
                />
              ))}
            </FeatureGrid>
          </div>
        </ContentContainer>
      </section>

      <CTASection
        eyebrow="One Ecosystem. Two Paths."
        title="Building stronger institutions."
        highlight="Elevating educator careers."
        description="Whether you are hiring exceptional talent or looking for your next opportunity, ShikshaElite connects the right people with the right possibilities."
        primaryAction={{ label: "For Institutions", to: "/institutions" }}
        secondaryAction={{ label: "For Educators", to: "/jobs" }}
      />
    </div>
  );
}

export function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", message: "" });
  const [sent, setSent] = useState(false);

  const mutation = useMutation({
    mutationFn: () => apiClient.post("/content/contact/", form),
    onSuccess: () => setSent(true),
  });

  return (
    <div className="bg-[#F5F7FA]">
      <PageHero
        eyebrow="Contact Us"
        title="Start a"
        highlight="Conversation."
        description="Reach out for candidate support, employer verification, institutional consulting, or policy and grievance reporting."
        theme="navy"
      />

      <section className="py-20 md:py-24">
        <ContentContainer>
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="space-y-8">
              <div>
                <SectionEyebrow label="Direct Channels" />
                <SectionHeading
                  title="Connect with"
                  highlight="ShikshaElite."
                  className="mt-5"
                />
              </div>

              <div className="space-y-6 border-t border-gray-200 pt-8 text-sm text-[#071B4D]">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#F4B400]" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Registered Office
                    </p>
                    <p className="mt-1 font-semibold">Bengaluru, Karnataka, India</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#F4B400]" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Email
                    </p>
                    <p className="mt-1 font-semibold">info@shikshaelite.com</p>
                    <p className="font-semibold">officeshikshaelite@gmail.com</p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#F4B400]" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-500">
                      Call / WhatsApp
                    </p>
                    <p className="mt-1 font-semibold tabular-nums">+91 93648 78590</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="border border-gray-200 bg-white p-8 md:p-10">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F4B400]">
                Send a Message
              </p>
              <h3 className="mt-2 text-2xl font-bold text-[#071B4D]">How can we help?</h3>

              {sent ? (
                <div className="mt-6 border-l-4 border-emerald-600 bg-emerald-50 p-5 text-sm font-semibold text-emerald-800">
                  Message received. Our team will respond shortly.
                </div>
              ) : (
                <form
                  className="mt-6 space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    mutation.mutate();
                  }}
                >
                  <Input
                    required
                    placeholder="Your Full Name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                  <Input
                    required
                    type="email"
                    placeholder="Email Address"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                  <Input
                    placeholder="Phone Number"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                  <Input
                    required
                    placeholder="Subject"
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  />
                  <Textarea
                    required
                    placeholder="Your message..."
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                  />
                  <PrimaryButton
                    type="submit"
                    variant="navy"
                    className="w-full"
                    disabled={mutation.isPending}
                  >
                    {mutation.isPending ? "Sending..." : "Send Message →"}
                  </PrimaryButton>
                </form>
              )}
            </div>
          </div>
        </ContentContainer>
      </section>
    </div>
  );
}

export function PrivacyPage() {
  const policies = [
    {
      number: "01",
      title: "Data Collection & Purpose",
      description:
        "ShikshaElite collects only the information necessary for education-sector recruitment, employer verification, and application tracking.",
    },
    {
      number: "02",
      title: "Candidate Privacy",
      description:
        "Private contact details and resumes are never publicly searchable by default. Employers can access your documents only when you apply or grant explicit consent.",
    },
    {
      number: "03",
      title: "No Candidate Placement Fees",
      description:
        "Employers and recruiters on ShikshaElite are strictly prohibited from charging candidates for interviews, applications, or job offers.",
    },
    {
      number: "04",
      title: "Grievance Contact",
      description:
        "Report policy concerns via any job page or email info@shikshaelite.com for prompt review by our compliance team.",
    },
  ];

  return (
    <div className="bg-white">
      <PageHero
        eyebrow="Trust & Governance"
        title="Privacy Policy, Terms &"
        highlight="Candidate Guidelines."
        description="Our commitment to ethical recruitment, candidate data protection, and transparent institutional verification."
        theme="navy"
      />

      <section className="bg-[#F5F7FA] py-20 md:py-24">
        <ContentContainer>
          <FeatureGrid columns={2} theme="light">
            {policies.map((policy) => (
              <FeatureCard
                key={policy.number}
                number={policy.number}
                title={policy.title}
                description={policy.description}
              />
            ))}
          </FeatureGrid>
        </ContentContainer>
      </section>
    </div>
  );
}
