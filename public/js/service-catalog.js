(function (root) {
    "use strict";

    var categories = {
        packages: {
            label: "Group Packages",
            shortLabel: "Packages",
            image: "img/services/growth-packages.webp",
            icon: "ion-md-gift",
            description: "Bundled solutions with a lower combined price and one coordinated delivery plan."
        },
        web: {
            label: "Websites & E-commerce",
            shortLabel: "Websites",
            image: "img/services/websites-ecommerce.webp",
            icon: "ion-md-laptop",
            description: "Responsive websites, online shops, booking journeys, SEO foundations and ongoing care."
        },
        social: {
            label: "Social Media & Advertising",
            shortLabel: "Social Media",
            image: "img/services/social-media.webp",
            icon: "ion-md-megaphone",
            description: "Content, community management, reels, advertising and influencer campaign support."
        },
        brand: {
            label: "Branding, Content & PR",
            shortLabel: "Brand & Content",
            image: "img/services/branding-content.webp",
            icon: "ion-md-color-palette",
            description: "Brand identity, sales documents, photography, video and public-relations content."
        },
        business: {
            label: "Business & Financial Advisory",
            shortLabel: "Business Plans",
            image: "img/services/business-strategy.webp",
            icon: "ion-md-stats",
            description: "Business plans, financial models, investor decks, market studies and growth strategy."
        },
        ai: {
            label: "AI & Business Automation",
            shortLabel: "AI Automation",
            image: "img/services/ai-automation.webp",
            icon: "ion-md-git-network",
            description: "Practical AI, lead capture, CRM, WhatsApp, email and reporting workflows."
        },
        print: {
            label: "Printing & Branded Materials",
            shortLabel: "Printing",
            image: "img/services/printing.webp",
            icon: "ion-md-print",
            description: "Design-to-production support for print, signage, events and branded merchandise."
        }
    };

    function service(id, category, name, price, billing, summary, includes, turnaround, bestFor, options) {
        return Object.assign({
            id: id,
            category: category,
            kind: category === "packages" ? "package" : "service",
            name: name,
            price: price,
            billing: billing || "one-off",
            summary: summary,
            includes: includes,
            turnaround: turnaround,
            bestFor: bestFor,
            pricePrefix: "From",
            note: "Final scope and delivery date are confirmed in your written quotation.",
            featured: false
        }, options || {});
    }

    var items = [
        service("PKG-WEB-01", "packages", "Website Launch Bundle", 320000, "one-off", "A complete first online presence built to start receiving enquiries.", ["Logo essentials", "Conversion landing page", "WhatsApp Business setup", "5 launch graphics"], "7–12 business days", "New businesses and personal brands", { featured: true, pricePrefix: "Package" }),
        service("PKG-WEB-02", "packages", "Business Website Pro", 550000, "one-off", "A polished multi-page website with the foundations needed for steady growth.", ["Up to 10 pages", "Lead forms and WhatsApp", "SEO foundation", "Professional email setup", "60-day care plan"], "15–25 business days", "Established SMEs and service firms", { featured: true, pricePrefix: "Package", note: "Domain, hosting and paid integrations are quoted separately where required." }),
        service("PKG-WEB-03", "packages", "Commerce Launch Bundle", 900000, "one-off", "Launch an online shop with a professional catalogue and customer acquisition assets.", ["Store with up to 75 products", "Mobile-money-ready checkout flow", "WhatsApp catalogue", "15 product photos", "10 launch graphics"], "20–35 business days", "Retailers, wholesalers and product brands", { featured: true, pricePrefix: "Package", note: "Payment-provider fees, domain, hosting and delivery integrations are excluded." }),
        service("PKG-SOC-01", "packages", "Social Starter", 150000, "month", "A consistent, professionally managed presence on two priority platforms.", ["12 branded posts", "2 short videos", "Captions and scheduling", "Comment monitoring", "Monthly report"], "Monthly service", "Small businesses starting consistent content", { pricePrefix: "Package" }),
        service("PKG-SOC-02", "packages", "Social Growth", 300000, "month", "A stronger content and engagement engine built for leads and visible growth.", ["20 branded posts", "4 short videos", "3 platforms", "Community management", "One campaign setup", "Monthly strategy call"], "Monthly service", "Growing brands that need leads", { featured: true, pricePrefix: "Package", note: "Advertising spend is paid separately by the client." }),
        service("PKG-SOC-03", "packages", "Social Authority", 500000, "month", "High-frequency content and campaign management for brands competing at scale.", ["30 branded posts", "8 short videos", "Up to 4 platforms", "Daily community care", "Paid-campaign management", "Detailed reporting"], "Monthly service", "Market leaders, institutions and public figures", { pricePrefix: "Package", note: "Advertising, influencer and production-location costs are excluded." }),
        service("PKG-AI-01", "packages", "Automation Essentials", 350000, "one-off", "Connect your website leads, forms and team alerts into one reliable workflow.", ["Automation audit", "One lead-capture workflow", "Email or WhatsApp alerts", "Simple lead tracker", "Team handover"], "7–12 business days", "SMEs losing enquiries or doing repetitive follow-up", { featured: true, pricePrefix: "Setup" }),
        service("PKG-AI-02", "packages", "AI Sales Desk", 850000, "one-off", "A practical AI-assisted enquiry and qualification system with human handover.", ["WhatsApp or website AI assistant", "Knowledge base setup", "Lead qualification", "CRM handover", "Analytics dashboard", "30-day optimisation"], "15–30 business days", "High-enquiry businesses and support teams", { featured: true, pricePrefix: "Setup", note: "Software, API, Meta conversation and hosting fees are billed separately." }),
        service("PKG-BIZ-01", "packages", "Funding-Ready Suite", 750000, "one-off", "The core documents required to explain, finance and present a serious venture.", ["Investor-ready business plan", "Five-year financial model", "Investor pitch deck", "Executive summary", "Two revision rounds"], "20–35 business days", "Funding, bank, grant and investor applications", { featured: true, pricePrefix: "Package" }),
        service("PKG-BRAND-01", "packages", "Brand Authority Suite", 450000, "one-off", "A cohesive identity and sales toolkit for a business ready to look established.", ["Visual identity system", "Company profile", "Brand photo session", "10 social templates", "Stationery designs"], "15–25 business days", "SMEs, consultants and corporate launches", { pricePrefix: "Package" }),
        service("PKG-MKT-01", "packages", "SME Digital Launch", 650000, "one-off", "Brand, website and launch marketing combined into one coordinated project.", ["Logo and visual identity", "5-page website", "WhatsApp Business catalogue", "One month Social Starter", "Launch campaign plan"], "20–35 business days", "New SMEs launching professionally", { featured: true, pricePrefix: "Package", note: "Domain, hosting, printing and advertising spend are excluded." }),
        service("PKG-MKT-02", "packages", "Growth Engine", 1250000, "one-off", "A complete conversion system joining web, content, advertising and automation.", ["10-page growth website", "Social Growth for one month", "SEO and analytics setup", "Lead automation", "Marketing plan", "Performance dashboard"], "30–45 business days", "Revenue-generating businesses ready to scale", { pricePrefix: "Package", note: "Advertising spend, third-party software, domain and hosting are excluded." }),

        service("WEB-01", "web", "Conversion Landing Page", 150000, "one-off", "A focused one-page site built around one offer, campaign or event.", ["Up to 7 sections", "Mobile-responsive build", "WhatsApp lead form", "Basic analytics and SEO"], "3–7 business days", "Ads, launches, events and single offers"),
        service("WEB-02", "web", "Starter Business Website", 250000, "one-off", "A credible online home for a small business with its essential information.", ["Up to 5 pages", "Contact and WhatsApp forms", "Mobile optimisation", "Google Maps", "Basic SEO"], "10–15 business days", "Startups, professionals and local SMEs", { featured: true, note: "Domain, hosting, premium plugins and paid media are excluded." }),
        service("WEB-03", "web", "Growth Business Website", 450000, "one-off", "A content-rich website designed to attract enquiries and support growth.", ["Up to 10 pages", "Custom page layouts", "Blog or resources", "Lead tracking", "SEO foundation"], "15–25 business days", "Growing service businesses and organisations", { featured: true, note: "Domain, hosting and paid integrations are excluded." }),
        service("WEB-04", "web", "Corporate or NGO Website", 850000, "one-off", "A structured institutional website for multiple programmes, teams or audiences.", ["Up to 20 pages", "News and publications", "Advanced forms", "Multilingual-ready structure", "Training and handover"], "25–45 business days", "Companies, NGOs, schools and institutions", { note: "Translation, domain, hosting and third-party systems are quoted separately." }),
        service("WEB-05", "web", "Starter E-commerce Store", 650000, "one-off", "An online shop with a clean catalogue, cart and practical order flow.", ["Up to 50 products", "Product categories", "Cart and checkout", "WhatsApp order fallback", "Basic store training"], "20–35 business days", "Retailers with a focused catalogue", { featured: true, note: "Payment-provider, hosting, domain and product-data entry beyond the stated limit are excluded." }),
        service("WEB-06", "web", "Growth E-commerce Store", 1200000, "one-off", "A larger store with stronger merchandising, automation and reporting.", ["Up to 250 products", "Mobile-money-ready integration", "Stock and order workflow", "Promotions and coupons", "Analytics dashboard"], "30–55 business days", "Established retailers and wholesalers", { note: "Payment-provider, ERP, courier, hosting and domain charges are excluded." }),
        service("WEB-07", "web", "Booking & Appointment Website", 550000, "one-off", "A website that lets customers request or schedule services with less back-and-forth.", ["Up to 8 pages", "Booking flow", "Automated confirmations", "WhatsApp handover", "Calendar integration"], "18–30 business days", "Clinics, salons, rentals, consultants and hospitality", { note: "Paid calendar, SMS, email and booking-platform subscriptions are excluded." }),
        service("WEB-08", "web", "Website Redesign & Speed Upgrade", 300000, "one-off", "Refresh an outdated site and improve usability, mobile display and conversion paths.", ["Visual redesign", "Mobile corrections", "Speed optimisation", "Lead-path review", "Basic SEO cleanup"], "10–25 business days", "Businesses with an existing underperforming website", { note: "Price assumes an accessible, maintainable current website; major rebuilds receive a custom quote." }),
        service("WEB-09", "web", "SEO Foundation & Local Search Setup", 120000, "one-off", "Make a website easier for Google and local customers to understand and find.", ["Technical audit", "Keyword map", "Page titles and metadata", "Local search setup", "Action report"], "5–10 business days", "Businesses that need discoverability", { note: "Ongoing content, paid listings and guaranteed rankings are not included." }),
        service("WEB-10", "web", "Website Care & Maintenance", 40000, "month", "Keep a business website updated, backed up and monitored after launch.", ["Routine updates", "Backup checks", "Security and uptime checks", "Up to 2 content edits", "Monthly status note"], "Monthly service", "Owners who do not want to manage the site", { note: "Major redesigns, new features, hosting and paid licenses are excluded." }),

        service("SOC-01", "social", "Social Account Setup & Optimisation", 25000, "per platform", "Launch or clean up one professional social profile so customers can act quickly.", ["Profile and cover setup", "Bio and contact optimisation", "Action buttons", "Security checklist"], "1–3 business days", "New pages and neglected profiles"),
        service("SOC-02", "social", "Social Media Audit & Strategy", 60000, "one-off", "A practical plan showing what to publish, where to focus and how to measure progress.", ["Channel audit", "Competitor review", "Audience and content pillars", "90-day roadmap", "KPI scorecard"], "4–7 business days", "Brands that need direction before posting"),
        service("SOC-03", "social", "Monthly Content Kit", 60000, "one-off", "Ready-to-post branded content for a month without full account management.", ["10 branded graphics", "10 captions", "Content calendar", "Hashtag and CTA guidance"], "5–10 business days", "Owners who post content themselves"),
        service("SOC-04", "social", "Short-Video Reel Pack", 100000, "4 videos", "Four edited vertical videos made for Reels, TikTok, Shorts or status marketing.", ["4 videos up to 45 seconds", "Editing and captions", "Music or sound treatment", "Cover frames"], "7–12 business days", "Product, service and personal brands", { note: "Complex location, talent, transport and product-shipping costs are excluded." }),
        service("SOC-05", "social", "Starter Social Management", 120000, "month", "Consistent management of two core platforms with simple reporting.", ["12 posts", "2 platforms", "Captions and scheduling", "Comment monitoring", "Monthly report"], "Monthly service", "Early-stage small businesses"),
        service("SOC-06", "social", "Growth Social Management", 250000, "month", "More content, video and active community work aimed at enquiries.", ["20 posts", "4 short videos", "Up to 3 platforms", "Community management", "Monthly strategy call"], "Monthly service", "Growing brands and customer acquisition", { featured: true }),
        service("SOC-07", "social", "Authority Social Management", 450000, "month", "High-frequency content and daily audience care for visible brands.", ["30 posts", "8 short videos", "Up to 4 platforms", "Daily engagement", "Campaign reporting"], "Monthly service", "Institutions, executives and established brands", { note: "Ad spend, influencers, travel and large productions are excluded." }),
        service("SOC-08", "social", "Meta Ads Launch", 50000, "one-off", "Set up a focused Facebook or Instagram campaign with correct tracking and targeting.", ["Campaign structure", "Audience setup", "One ad creative adaptation", "Tracking check", "Launch report"], "3–5 business days", "Businesses testing paid lead generation", { note: "Advertising spend is paid separately by the client." }),
        service("SOC-09", "social", "Paid Advertising Management", 100000, "month minimum", "Ongoing campaign monitoring, testing and optimisation across one ad platform.", ["Campaign management", "Budget pacing", "Creative testing guidance", "Lead-quality review", "Monthly report"], "Monthly service", "Businesses spending consistently on ads", { note: "Fee is the greater of 100,000 FCFA/month or 15% of ad spend. Ad spend is excluded." }),
        service("SOC-10", "social", "Influencer Campaign Management", 150000, "campaign", "Plan and coordinate a credible creator campaign from shortlist to reporting.", ["Creator shortlist", "Brief and deliverables", "Negotiation support", "Publication tracking", "Campaign report"], "10–25 business days", "Product launches, events and awareness", { note: "Influencer fees, product shipping, travel and paid boosting are excluded." }),

        service("BRD-01", "brand", "Professional Logo Essentials", 35000, "one-off", "A clean, original logo system that works across digital and print touchpoints.", ["2 initial concepts", "2 revision rounds", "Colour and mono versions", "PNG, JPG and vector files"], "4–7 business days", "Startups and small brands"),
        service("BRD-02", "brand", "Complete Visual Identity", 120000, "one-off", "A consistent visual system that makes every customer touchpoint feel related.", ["Logo suite", "Colours and typography", "Mini brand guide", "Stationery designs", "Social profile kit"], "8–15 business days", "Brands launching or professionalising", { featured: true }),
        service("BRD-03", "brand", "Rebranding & Brand Refresh", 180000, "one-off", "Modernise an existing identity while protecting the recognition already built.", ["Brand audit", "Refined identity", "Updated colour and type system", "Transition guidance", "Core templates"], "10–20 business days", "Businesses with an outdated or inconsistent image"),
        service("BRD-04", "brand", "Company Profile Design", 100000, "up to 12 pages", "A persuasive company document for clients, partners, tenders and investors.", ["Content structure", "Copy refinement", "Up to 12 designed pages", "Print and digital PDF"], "7–12 business days", "Companies, consultants, NGOs and suppliers", { note: "Extensive research, translation and printing are quoted separately." }),
        service("BRD-05", "brand", "Product or Service Catalogue Design", 120000, "up to 16 pages", "A sales-ready catalogue that organises offers, features and prices clearly.", ["Information architecture", "Up to 16 designed pages", "Image treatment", "WhatsApp-ready PDF", "Print-ready PDF"], "8–15 business days", "Retailers, wholesalers and service companies", { note: "Photography, copy research, translation and printing are excluded." }),
        service("BRD-06", "brand", "Flyer or Promotional Poster Design", 10000, "per design", "A clear, on-brand promotional design prepared for social sharing and print.", ["One concept", "Two sizes", "Two revision rounds", "Digital and print-ready files"], "1–3 business days", "Promotions, events and announcements"),
        service("BRD-07", "brand", "Professional Presentation Design", 80000, "up to 15 slides", "Turn rough content into a convincing presentation with strong visual hierarchy.", ["Story and slide cleanup", "Up to 15 designed slides", "Charts and infographics", "Editable file and PDF"], "5–10 business days", "Sales, training, conferences and management", { note: "Deep research, financial modelling and extensive copywriting are excluded." }),
        service("BRD-08", "brand", "Product Photography Session", 100000, "session", "Create clean, usable product images for catalogues, e-commerce and social media.", ["Up to 20 products", "Simple styling", "20 edited images", "Web and social exports"], "5–10 business days", "Retail, food, beauty and consumer-product brands", { note: "Studio hire, models, travel, complex props and delivery are excluded." }),
        service("BRD-09", "brand", "Short Video Advertisement", 60000, "per video", "A concise promotional video edited for mobile-first sales and social campaigns.", ["Up to 45 seconds", "Editing and captions", "Logo and CTA treatment", "Vertical and square exports"], "5–10 business days", "Offers, launches and awareness", { note: "Actors, voice talent, locations, travel and complex filming are quoted separately." }),
        service("BRD-10", "brand", "PR Launch Pack", 150000, "campaign", "Prepare a professional story and media materials for a launch or milestone.", ["Press release", "Founder or company fact sheet", "Media pitch email", "10-target media list", "Follow-up tracker"], "7–12 business days", "Launches, partnerships, events and achievements", { note: "Guaranteed publication and paid media placement are not included." }),

        service("BIZ-01", "business", "Business Clarity Consultation", 25000, "60-minute session", "A focused session to diagnose a business challenge and agree practical next steps.", ["Pre-session questionnaire", "60-minute consultation", "Priority action summary", "Relevant templates"], "Within 3 business days", "Founders needing direction before a larger project"),
        service("BIZ-02", "business", "Lean Business Plan", 150000, "one-off", "A concise operating plan that turns an idea into a structured business model.", ["Business model", "Market overview", "Marketing and operations", "Basic 3-year forecast", "Editable document"], "10–15 business days", "Small self-funded ventures and internal planning"),
        service("BIZ-03", "business", "Professional Business Plan", 300000, "one-off", "A detailed plan for management, partners, lenders and serious growth decisions.", ["Executive summary", "Market and competitor analysis", "Marketing and operations plans", "Management structure", "Five-year forecast"], "15–25 business days", "Operating SMEs and structured new ventures", { featured: true }),
        service("BIZ-04", "business", "Investor-Ready Business Plan", 500000, "one-off", "A rigorous, presentation-ready plan designed around investment questions and evidence.", ["Investor narrative", "Primary and secondary research", "Five-year model", "Funding request and use of funds", "Risk and implementation plan"], "20–35 business days", "Equity, bank, grant and institutional funding", { featured: true, note: "Specialist legal, engineering, audit and field-survey costs are excluded." }),
        service("BIZ-05", "business", "Financial Plan & Five-Year Model", 180000, "one-off", "A transparent financial model connecting assumptions to profitability and cash needs.", ["Revenue assumptions", "Operating costs", "Profit and loss", "Cash flow", "Break-even and scenarios"], "7–15 business days", "Planning, funding and pricing decisions", { note: "This is planning support, not an audit or statutory accounting service." }),
        service("BIZ-06", "business", "Investor Pitch Deck", 150000, "up to 15 slides", "A concise funding story that makes the opportunity, traction and ask easy to grasp.", ["Narrative structure", "Up to 15 slides", "Charts and key metrics", "Editable deck and PDF", "Pitch notes"], "7–12 business days", "Investor meetings, competitions and partnerships"),
        service("BIZ-07", "business", "Marketing Plan", 150000, "one-off", "A practical market approach linking target customers, channels, campaigns and budget.", ["Market positioning", "Customer profiles", "Channel strategy", "12-month activity plan", "Budget and KPIs"], "8–15 business days", "Businesses that need an actionable growth roadmap"),
        service("BIZ-08", "business", "Market Research Report", 250000, "one-off", "Decision-focused research on customers, competition, demand and market entry.", ["Research questions", "Desk research", "Competitor mapping", "Customer insights", "Recommendations"], "12–25 business days", "New products, locations and expansion", { note: "Large surveys, travel, enumerators and purchased datasets are quoted separately." }),
        service("BIZ-09", "business", "Strategic Plan", 350000, "one-off", "A three-to-five-year direction with priorities, owners and measurable results.", ["Situation analysis", "Vision and strategic pillars", "Objectives and KPIs", "Implementation roadmap", "Review framework"], "15–30 business days", "SMEs, NGOs, associations and institutions"),
        service("BIZ-10", "business", "Funding or Grant Proposal", 250000, "one-off", "A tailored proposal aligning the project case, activities, budget and results to a funder.", ["Funder-fit review", "Proposal narrative", "Results framework", "Budget support", "Compliance checklist"], "10–25 business days", "NGOs, startups and social-impact projects", { note: "Funding outcomes cannot be guaranteed; complex donor forms and field research may change the quote." }),

        service("AI-01", "ai", "AI Readiness & Automation Audit", 75000, "one-off", "Identify the safest high-value processes to automate before buying tools.", ["Process interviews", "Automation opportunity map", "Tool recommendations", "Risk and data checklist", "90-day roadmap"], "5–8 business days", "Teams unsure where AI will genuinely help"),
        service("AI-02", "ai", "Team Prompt & Workflow Kit", 100000, "one-off", "A reusable set of approved AI prompts and workflows for faster daily work.", ["Up to 15 custom prompts", "Role-based workflows", "Quality checklist", "Team guide", "One training session"], "5–10 business days", "Marketing, admin, sales and leadership teams"),
        service("AI-03", "ai", "WhatsApp Business Pro Setup", 100000, "one-off", "Transform WhatsApp Business into a clearer catalogue and enquiry channel.", ["Business profile optimisation", "Up to 30 catalogue listings", "Quick replies", "Labels and lead stages", "Team response guide"], "4–8 business days", "Businesses selling and supporting customers on WhatsApp", { featured: true }),
        service("AI-04", "ai", "Lead Capture & Follow-up Automation", 250000, "one-off", "Route website or campaign enquiries into an organised tracker with fast alerts.", ["Form integration", "Lead database", "Instant team alerts", "Follow-up reminders", "Basic performance report"], "7–15 business days", "Businesses losing leads between channels", { note: "Software subscriptions, SMS and messaging charges are excluded." }),
        service("AI-05", "ai", "Email Marketing Automation", 250000, "one-off", "Set up a professional welcome, nurture or reactivation email sequence.", ["Audience and goal mapping", "Up to 5 emails", "Automation workflow", "Template design", "Testing and handover"], "8–15 business days", "Businesses with repeat enquiries or customer lists", { note: "Email-platform subscription and large-volume sending fees are excluded." }),
        service("AI-06", "ai", "CRM & Sales Pipeline Automation", 350000, "one-off", "Create a simple, trackable sales pipeline so every enquiry has an owner and next step.", ["CRM setup", "Custom lead stages", "Task and follow-up automation", "Dashboard", "Team training"], "10–20 business days", "Sales teams managing leads in chats or spreadsheets", { note: "CRM licenses, data migration beyond agreed limits and custom integrations are excluded." }),
        service("AI-07", "ai", "AI Website Chatbot", 300000, "one-off", "Answer common questions, capture lead details and hand serious enquiries to a person.", ["Chatbot setup", "FAQ knowledge base", "Lead capture", "Human escalation", "30-day refinement"], "10–18 business days", "Service websites with recurring questions", { note: "AI usage, chatbot platform and hosting charges are excluded." }),
        service("AI-08", "ai", "AI WhatsApp Sales Assistant", 750000, "one-off", "A trained assistant for frequent questions, lead qualification and human handover on WhatsApp.", ["Conversation design", "Knowledge base", "Lead qualification", "Human handover", "Dashboard and testing"], "15–30 business days", "High-volume sales, booking and support teams", { featured: true, note: "Meta approval, API conversations, AI usage, hosting and support software are billed separately." }),
        service("AI-09", "ai", "Custom Workflow Automation", 400000, "per workflow", "Connect repetitive tasks across forms, spreadsheets, email, CRM and business apps.", ["Workflow design", "Up to 4 connected systems", "Error handling", "Documentation", "Team handover"], "10–25 business days", "Repetitive multi-step office processes", { note: "Complex enterprise APIs, paid connectors, software subscriptions and data cleanup are excluded." }),
        service("AI-10", "ai", "Automated Reporting Dashboard", 450000, "one-off", "Bring marketing, sales or operations data into one decision-ready view.", ["Data-source mapping", "Dashboard design", "Scheduled refresh", "KPI definitions", "Training"], "12–25 business days", "Leaders who need regular performance visibility", { note: "Paid data connectors, licences and major data cleaning are excluded." }),

        service("PRN-01", "print", "Premium Business Cards", 15000, "100 cards", "Professional cards printed on quality stock with a clean brand presentation.", ["Design or file check", "100 double-sided cards", "Standard premium finish", "Print-ready archive"], "3–7 business days", "Founders, teams and sales staff", { note: "Special finishes, delivery and urgent production are quoted separately." }),
        service("PRN-02", "print", "A5 Promotional Flyers", 50000, "500 copies", "Cost-effective flyers for launches, offers, events and local distribution.", ["Design or file check", "500 A5 copies", "Full colour", "Standard paper finish"], "4–8 business days", "Retail promotions, events and awareness", { note: "Paper, finish, quantity, delivery and production urgency can change the final price." }),
        service("PRN-03", "print", "Branded Letterheads", 30000, "100 sheets", "Crisp company stationery for quotations, letters, invoices and official communication.", ["Letterhead design", "100 A4 sheets", "Full-colour print", "Editable digital template"], "4–8 business days", "Registered businesses, NGOs and institutions"),
        service("PRN-04", "print", "Brochure Printing", 100000, "50 copies", "A professionally finished short brochure for sales, events or institutional presentation.", ["File preflight", "Up to 12 pages", "50 copies", "Stapled standard finish"], "7–12 business days", "Company profiles, programmes and offers", { note: "Design, premium paper, special finishes, delivery and extra pages are quoted separately." }),
        service("PRN-05", "print", "Product Catalogue Printing", 180000, "100 copies", "Durable catalogues that make products and services easier to browse and order.", ["File preflight", "Up to 16 pages", "100 copies", "Standard bound finish"], "8–15 business days", "Retailers, distributors and service businesses", { note: "Catalogue design, special binding, premium stock, delivery and extra pages are excluded." }),
        service("PRN-06", "print", "Roll-up Banner", 60000, "per unit", "A portable event and office display supplied ready to stand.", ["Design or file check", "Printed roll-up graphic", "Stand and carry bag", "Standard indoor finish"], "4–8 business days", "Events, offices, exhibitions and activations"),
        service("PRN-07", "print", "Vinyl Banner", 4000, "per m²", "Weather-conscious large-format visibility for shops, events and outdoor campaigns.", ["File check", "Full-colour vinyl print", "Finished edges", "Eyelets where required"], "3–7 business days", "Outdoor promotions, storefronts and events", { note: "Design, installation, support frame, transport and premium materials are excluded." }),
        service("PRN-08", "print", "Branded T-shirts", 7500, "per shirt", "Wearable brand visibility for teams, promotions and events.", ["One-position print", "Standard cotton T-shirt", "Basic file preparation", "Quality check"], "5–12 business days", "Teams, launches, campaigns and events", { note: "Final price depends on quantity, garment quality, sizes, print method, colours and delivery." }),
        service("PRN-09", "print", "Branded Mugs", 3500, "per mug", "A practical branded gift for clients, teams and promotional campaigns.", ["Full-colour mug print", "Basic artwork setup", "Individual quality check", "Protective packing"], "4–10 business days", "Gifts, onboarding and customer appreciation", { note: "Minimum quantities, premium mugs, packaging and delivery may change the quote." }),
        service("PRN-10", "print", "Startup Print Pack", 150000, "one-off", "The essential printed materials for a credible launch or new office.", ["100 business cards", "100 letterheads", "500 A5 flyers", "One roll-up", "File checks"], "8–15 business days", "New businesses and branch launches", { featured: true, pricePrefix: "Package", note: "Design changes, premium finishes, delivery and installation are quoted separately." })
    ];

    /* Approved Cameroon-market starting prices, September 2026. Keeping the
       values in one explicit table makes future price reviews safer and faster. */
    var cameroonPrices = {
        "PKG-WEB-01": 150000, "PKG-WEB-02": 250000, "PKG-WEB-03": 450000,
        "PKG-SOC-01": 70000, "PKG-SOC-02": 120000, "PKG-SOC-03": 180000,
        "PKG-AI-01": 150000, "PKG-AI-02": 450000, "PKG-BIZ-01": 450000,
        "PKG-BRAND-01": 200000, "PKG-MKT-01": 300000, "PKG-MKT-02": 650000,
        "WEB-01": 75000, "WEB-02": 125000, "WEB-03": 200000, "WEB-04": 350000,
        "WEB-05": 350000, "WEB-06": 650000, "WEB-07": 250000, "WEB-08": 150000,
        "WEB-09": 75000, "WEB-10": 25000,
        "SOC-01": 15000, "SOC-02": 35000, "SOC-03": 40000, "SOC-04": 60000,
        "SOC-05": 60000, "SOC-06": 100000, "SOC-07": 180000, "SOC-08": 30000,
        "SOC-09": 60000, "SOC-10": 75000,
        "BRD-01": 20000, "BRD-02": 60000, "BRD-03": 80000, "BRD-04": 60000,
        "BRD-05": 70000, "BRD-06": 5000, "BRD-07": 50000, "BRD-08": 60000,
        "BRD-09": 35000, "BRD-10": 80000,
        "BIZ-01": 15000, "BIZ-02": 80000, "BIZ-03": 175000, "BIZ-04": 350000,
        "BIZ-05": 120000, "BIZ-06": 100000, "BIZ-07": 100000, "BIZ-08": 150000,
        "BIZ-09": 200000, "BIZ-10": 150000,
        "AI-01": 40000, "AI-02": 60000, "AI-03": 50000, "AI-04": 150000,
        "AI-05": 150000, "AI-06": 225000, "AI-07": 175000, "AI-08": 450000,
        "AI-09": 250000, "AI-10": 250000,
        "PRN-01": 5000, "PRN-02": 45000, "PRN-03": 20000, "PRN-04": 60000,
        "PRN-05": 100000, "PRN-06": 35000, "PRN-07": 3500, "PRN-08": 5000,
        "PRN-09": 2000, "PRN-10": 100000
    };

    function slugify(value) {
        return value.toLowerCase()
            .replace(/&/g, " and ")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");
    }

    items.forEach(function (item) {
        item.price = cameroonPrices[item.id];
        item.slug = slugify(item.name);
        item.detailUrl = "services/" + item.slug + ".html";
        item.webImage = "img/service-pages/" + item.slug + ".webp";
        item.whatsappImage = "catalog/whatsapp-images/" + item.id.toLowerCase() + ".jpg";

        if (item.id === "SOC-09") {
            item.note = "Fee is the greater of 60,000 FCFA/month or 15% of ad spend. Ad spend is excluded.";
        }
    });

    var catalog = {
        brand: "Eyiyce Studios",
        whatsapp: "237673455986",
        whatsappDisplay: "+237 673 455 986",
        email: "eyiycestudios@gmail.com",
        currency: "FCFA",
        locale: "en-CM",
        categories: categories,
        items: items,
        updated: "14 September 2026",
        generalNote: "Affordable Cameroon SME starting prices in FCFA, benchmarked against published local market rates in September 2026. A written quotation confirms the final scope, delivery, revisions and payment schedule. VAT, advertising spend, software subscriptions, hosting, domain names, payment-provider charges, influencer fees, travel, delivery and specialist third-party work are excluded unless an item says otherwise."
    };

    root.EYIYCE_CATALOG = catalog;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = catalog;
    }
}(typeof window !== "undefined" ? window : globalThis));
