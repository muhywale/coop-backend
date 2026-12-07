--
-- PostgreSQL database dump
--

\restrict Wn5dWNkZ7luC5YrY0GEAdAycKK0trmRMJbsIDoOuU7Fhl8jVL0GlCLNEWwRT76m

-- Dumped from database version 18.6 (Debian 18.6-1.pgdg13+2)
-- Dumped by pg_dump version 18.4

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: activity_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activity_log (
    id bigint NOT NULL,
    cooperative_id integer,
    user_id integer,
    username text NOT NULL,
    role text,
    action text NOT NULL,
    summary text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    ip text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: activity_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.activity_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: activity_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.activity_log_id_seq OWNED BY public.activity_log.id;


--
-- Name: chart_of_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.chart_of_accounts (
    id integer NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    account_type text NOT NULL,
    normal_balance text NOT NULL,
    active boolean DEFAULT true,
    cooperative_id integer
);


--
-- Name: chart_of_accounts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.chart_of_accounts_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: chart_of_accounts_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.chart_of_accounts_id_seq OWNED BY public.chart_of_accounts.id;


--
-- Name: contributions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.contributions (
    id integer NOT NULL,
    member_id integer,
    amount numeric(12,2) NOT NULL,
    contribution_date date DEFAULT CURRENT_DATE,
    type text,
    notes text,
    product_id integer,
    cooperative_id integer,
    loan_id integer
);


--
-- Name: contributions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.contributions_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: contributions_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.contributions_id_seq OWNED BY public.contributions.id;


--
-- Name: cooperative_logos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cooperative_logos (
    cooperative_id integer NOT NULL,
    data bytea NOT NULL,
    content_type text NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: cooperative_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cooperative_rules (
    cooperative_id integer NOT NULL,
    borrow_multiple numeric(6,2),
    borrow_deduct_outstanding boolean DEFAULT true NOT NULL,
    borrow_product_ids integer[] DEFAULT '{}'::integer[] NOT NULL,
    withdrawable_product_ids integer[] DEFAULT '{}'::integer[] NOT NULL,
    fine_product_id integer,
    fines_start date,
    form_fee_product_id integer
);


--
-- Name: cooperatives; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cooperatives (
    id integer NOT NULL,
    name text NOT NULL,
    subdomain text,
    logo_url text,
    primary_color text DEFAULT '#2f7ed8'::text,
    active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT now(),
    contact_phone text,
    contact_whatsapp text,
    payment_note text,
    repayment_rounding integer DEFAULT 1 NOT NULL
);


--
-- Name: cooperatives_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.cooperatives_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: cooperatives_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.cooperatives_id_seq OWNED BY public.cooperatives.id;


--
-- Name: fine_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fine_rules (
    id integer NOT NULL,
    cooperative_id integer NOT NULL,
    period_type text NOT NULL,
    member_group text NOT NULL,
    enabled boolean DEFAULT true NOT NULL,
    fixed_amount numeric(14,2) DEFAULT 0 NOT NULL,
    fixed_when text DEFAULT 'nothing_paid'::text NOT NULL,
    percent numeric(6,2) DEFAULT 0 NOT NULL,
    base text DEFAULT 'all'::text NOT NULL,
    CONSTRAINT fine_rules_base_check CHECK ((base = ANY (ARRAY['all'::text, 'savings'::text, 'loan'::text]))),
    CONSTRAINT fine_rules_fixed_amount_check CHECK ((fixed_amount >= (0)::numeric)),
    CONSTRAINT fine_rules_fixed_when_check CHECK ((fixed_when = ANY (ARRAY['nothing_paid'::text, 'any_shortfall'::text]))),
    CONSTRAINT fine_rules_member_group_check CHECK ((member_group = ANY (ARRAY['no_loan'::text, 'on_loan'::text]))),
    CONSTRAINT fine_rules_percent_check CHECK (((percent >= (0)::numeric) AND (percent <= (100)::numeric))),
    CONSTRAINT fine_rules_period_type_check CHECK ((period_type = ANY (ARRAY['month'::text, 'week'::text])))
);


--
-- Name: fine_rules_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.fine_rules_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: fine_rules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.fine_rules_id_seq OWNED BY public.fine_rules.id;


--
-- Name: journal_entries; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.journal_entries (
    id integer NOT NULL,
    entry_date date DEFAULT CURRENT_DATE,
    description text,
    source text DEFAULT 'manual'::text,
    source_id integer,
    created_at timestamp without time zone DEFAULT now(),
    cooperative_id integer
);


--
-- Name: journal_entries_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.journal_entries_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: journal_entries_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.journal_entries_id_seq OWNED BY public.journal_entries.id;


--
-- Name: journal_lines; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.journal_lines (
    id integer NOT NULL,
    journal_entry_id integer,
    account_id integer,
    debit numeric(14,2) DEFAULT 0,
    credit numeric(14,2) DEFAULT 0,
    cooperative_id integer
);


--
-- Name: journal_lines_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.journal_lines_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: journal_lines_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.journal_lines_id_seq OWNED BY public.journal_lines.id;


--
-- Name: journal_lines_snapshot; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.journal_lines_snapshot (
    id integer,
    journal_entry_id integer,
    account_id integer,
    debit numeric(14,2),
    credit numeric(14,2),
    cooperative_id integer
);


--
-- Name: loan_borrowing_rules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.loan_borrowing_rules (
    id integer NOT NULL,
    cooperative_id integer NOT NULL,
    loan_product_id integer NOT NULL,
    multiple numeric(6,2) NOT NULL,
    savings_product_ids integer[] DEFAULT '{}'::integer[] NOT NULL,
    deduct_mode text DEFAULT 'same'::text NOT NULL,
    CONSTRAINT loan_borrowing_rules_deduct_mode_check CHECK ((deduct_mode = ANY (ARRAY['none'::text, 'same'::text, 'all'::text]))),
    CONSTRAINT loan_borrowing_rules_multiple_check CHECK ((multiple > (0)::numeric))
);


--
-- Name: loan_borrowing_rules_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.loan_borrowing_rules_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: loan_borrowing_rules_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.loan_borrowing_rules_id_seq OWNED BY public.loan_borrowing_rules.id;


--
-- Name: loan_form_fees; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.loan_form_fees (
    id integer NOT NULL,
    cooperative_id integer NOT NULL,
    loan_product_id integer NOT NULL,
    amount numeric(14,2) NOT NULL,
    CONSTRAINT loan_form_fees_amount_check CHECK ((amount >= (0)::numeric))
);


--
-- Name: loan_form_fees_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.loan_form_fees_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: loan_form_fees_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.loan_form_fees_id_seq OWNED BY public.loan_form_fees.id;


--
-- Name: loan_installment_overrides; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.loan_installment_overrides (
    id integer NOT NULL,
    cooperative_id integer NOT NULL,
    loan_id integer NOT NULL,
    amount numeric(14,2) NOT NULL,
    effective_from date NOT NULL,
    effective_to date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT loan_installment_overrides_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT loan_installment_overrides_check CHECK (((effective_to IS NULL) OR (effective_to >= effective_from)))
);


--
-- Name: loan_installment_overrides_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.loan_installment_overrides_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: loan_installment_overrides_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.loan_installment_overrides_id_seq OWNED BY public.loan_installment_overrides.id;


--
-- Name: loan_repayments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.loan_repayments (
    id integer NOT NULL,
    loan_id integer,
    amount numeric(12,2) NOT NULL,
    repayment_date date DEFAULT CURRENT_DATE,
    cooperative_id integer
);


--
-- Name: loan_repayments_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.loan_repayments_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: loan_repayments_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.loan_repayments_id_seq OWNED BY public.loan_repayments.id;


--
-- Name: loans; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.loans (
    id integer NOT NULL,
    member_id integer,
    principal numeric(12,2) NOT NULL,
    interest_rate numeric(5,2),
    date_issued date DEFAULT CURRENT_DATE,
    status text DEFAULT 'active'::text,
    product_id integer,
    cooperative_id integer,
    duration_unit text DEFAULT 'months'::text,
    interest_amount numeric(14,2) DEFAULT 0,
    duration_value integer,
    is_opening boolean DEFAULT false,
    form_fee_due numeric(14,2) DEFAULT 0 NOT NULL
);


--
-- Name: loans_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.loans_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: loans_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.loans_id_seq OWNED BY public.loans.id;


--
-- Name: member_aliases; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.member_aliases (
    id integer NOT NULL,
    member_id integer NOT NULL,
    alias text NOT NULL,
    cooperative_id integer NOT NULL,
    created_at timestamp without time zone DEFAULT now()
);


--
-- Name: member_aliases_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.member_aliases_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: member_aliases_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.member_aliases_id_seq OWNED BY public.member_aliases.id;


--
-- Name: member_dues; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.member_dues (
    id integer NOT NULL,
    cooperative_id integer NOT NULL,
    member_id integer NOT NULL,
    product_id integer NOT NULL,
    amount numeric(14,2) NOT NULL,
    effective_from date NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT member_dues_amount_check CHECK ((amount >= (0)::numeric))
);


--
-- Name: member_dues_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.member_dues_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: member_dues_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.member_dues_id_seq OWNED BY public.member_dues.id;


--
-- Name: member_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.member_requests (
    id integer NOT NULL,
    cooperative_id integer NOT NULL,
    member_id integer NOT NULL,
    type text NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    member_note text,
    status text DEFAULT 'pending'::text NOT NULL,
    admin_note text,
    decided_by integer,
    decided_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: member_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.member_requests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: member_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.member_requests_id_seq OWNED BY public.member_requests.id;


--
-- Name: members; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.members (
    id integer NOT NULL,
    full_name text NOT NULL,
    email text,
    phone text,
    join_date date DEFAULT CURRENT_DATE,
    status text DEFAULT 'active'::text,
    cooperative_id integer,
    member_number text,
    bank_account_number text,
    address text,
    next_of_kin_name text,
    next_of_kin_phone text,
    next_of_kin_relationship text,
    occupation text,
    department text,
    date_joined date,
    retirement_date date,
    bank_name text,
    passbook_to date,
    passbook_savings numeric(16,2),
    passbook_loans numeric(16,2),
    passbook_updated_at timestamp with time zone
);


--
-- Name: members_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.members_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: members_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.members_id_seq OWNED BY public.members.id;


--
-- Name: notices; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notices (
    id integer NOT NULL,
    cooperative_id integer NOT NULL,
    title text NOT NULL,
    body text NOT NULL,
    pinned boolean DEFAULT false NOT NULL,
    expires_on date,
    created_by integer,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: notices_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notices_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: notices_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notices_id_seq OWNED BY public.notices.id;


--
-- Name: password_reset_requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.password_reset_requests (
    id integer NOT NULL,
    user_id integer NOT NULL,
    cooperative_id integer NOT NULL,
    note text,
    status text DEFAULT 'pending'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone,
    resolved_by integer
);


--
-- Name: password_reset_requests_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.password_reset_requests_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: password_reset_requests_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.password_reset_requests_id_seq OWNED BY public.password_reset_requests.id;


--
-- Name: products; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.products (
    id integer NOT NULL,
    name text NOT NULL,
    category text NOT NULL,
    interest_type text,
    interest_rate numeric(5,2),
    description text,
    active boolean DEFAULT true,
    linked_account_id integer,
    cooperative_id integer,
    is_compulsory boolean DEFAULT false,
    expected_amount numeric(12,2),
    due_frequency text DEFAULT 'monthly'::text,
    interest_product_id integer,
    first_payment_offset smallint DEFAULT 1 NOT NULL,
    interest_rules jsonb DEFAULT '[]'::jsonb NOT NULL,
    due_start_month smallint,
    due_end_month smallint,
    CONSTRAINT products_due_end_month_check CHECK (((due_end_month >= 1) AND (due_end_month <= 12))),
    CONSTRAINT products_due_start_month_check CHECK (((due_start_month >= 1) AND (due_start_month <= 12)))
);


--
-- Name: products_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.products_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: products_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.products_id_seq OWNED BY public.products.id;


--
-- Name: settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settings (
    id integer NOT NULL,
    default_cash_account_id integer,
    cooperative_id integer NOT NULL
);


--
-- Name: settings_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.settings_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: settings_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.settings_id_seq OWNED BY public.settings.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id integer NOT NULL,
    member_id integer,
    email text,
    password_hash text NOT NULL,
    role text DEFAULT 'member'::text,
    created_at timestamp without time zone DEFAULT now(),
    username text,
    must_change_password boolean DEFAULT true,
    cooperative_id integer,
    password_changed_at timestamp with time zone
);


--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_id_seq OWNED BY public.users.id;


--
-- Name: activity_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_log ALTER COLUMN id SET DEFAULT nextval('public.activity_log_id_seq'::regclass);


--
-- Name: chart_of_accounts id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chart_of_accounts ALTER COLUMN id SET DEFAULT nextval('public.chart_of_accounts_id_seq'::regclass);


--
-- Name: contributions id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contributions ALTER COLUMN id SET DEFAULT nextval('public.contributions_id_seq'::regclass);


--
-- Name: cooperatives id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cooperatives ALTER COLUMN id SET DEFAULT nextval('public.cooperatives_id_seq'::regclass);


--
-- Name: fine_rules id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fine_rules ALTER COLUMN id SET DEFAULT nextval('public.fine_rules_id_seq'::regclass);


--
-- Name: journal_entries id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journal_entries ALTER COLUMN id SET DEFAULT nextval('public.journal_entries_id_seq'::regclass);


--
-- Name: journal_lines id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journal_lines ALTER COLUMN id SET DEFAULT nextval('public.journal_lines_id_seq'::regclass);


--
-- Name: loan_borrowing_rules id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_borrowing_rules ALTER COLUMN id SET DEFAULT nextval('public.loan_borrowing_rules_id_seq'::regclass);


--
-- Name: loan_form_fees id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_form_fees ALTER COLUMN id SET DEFAULT nextval('public.loan_form_fees_id_seq'::regclass);


--
-- Name: loan_installment_overrides id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_installment_overrides ALTER COLUMN id SET DEFAULT nextval('public.loan_installment_overrides_id_seq'::regclass);


--
-- Name: loan_repayments id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_repayments ALTER COLUMN id SET DEFAULT nextval('public.loan_repayments_id_seq'::regclass);


--
-- Name: loans id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loans ALTER COLUMN id SET DEFAULT nextval('public.loans_id_seq'::regclass);


--
-- Name: member_aliases id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_aliases ALTER COLUMN id SET DEFAULT nextval('public.member_aliases_id_seq'::regclass);


--
-- Name: member_dues id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_dues ALTER COLUMN id SET DEFAULT nextval('public.member_dues_id_seq'::regclass);


--
-- Name: member_requests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_requests ALTER COLUMN id SET DEFAULT nextval('public.member_requests_id_seq'::regclass);


--
-- Name: members id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members ALTER COLUMN id SET DEFAULT nextval('public.members_id_seq'::regclass);


--
-- Name: notices id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notices ALTER COLUMN id SET DEFAULT nextval('public.notices_id_seq'::regclass);


--
-- Name: password_reset_requests id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_requests ALTER COLUMN id SET DEFAULT nextval('public.password_reset_requests_id_seq'::regclass);


--
-- Name: products id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products ALTER COLUMN id SET DEFAULT nextval('public.products_id_seq'::regclass);


--
-- Name: settings id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings ALTER COLUMN id SET DEFAULT nextval('public.settings_id_seq'::regclass);


--
-- Name: users id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN id SET DEFAULT nextval('public.users_id_seq'::regclass);


--
-- Name: activity_log activity_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_log
    ADD CONSTRAINT activity_log_pkey PRIMARY KEY (id);


--
-- Name: chart_of_accounts chart_of_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chart_of_accounts
    ADD CONSTRAINT chart_of_accounts_pkey PRIMARY KEY (id);


--
-- Name: contributions contributions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contributions
    ADD CONSTRAINT contributions_pkey PRIMARY KEY (id);


--
-- Name: cooperative_logos cooperative_logos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cooperative_logos
    ADD CONSTRAINT cooperative_logos_pkey PRIMARY KEY (cooperative_id);


--
-- Name: cooperative_rules cooperative_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cooperative_rules
    ADD CONSTRAINT cooperative_rules_pkey PRIMARY KEY (cooperative_id);


--
-- Name: cooperatives cooperatives_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cooperatives
    ADD CONSTRAINT cooperatives_pkey PRIMARY KEY (id);


--
-- Name: cooperatives cooperatives_subdomain_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cooperatives
    ADD CONSTRAINT cooperatives_subdomain_key UNIQUE (subdomain);


--
-- Name: fine_rules fine_rules_cooperative_id_period_type_member_group_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fine_rules
    ADD CONSTRAINT fine_rules_cooperative_id_period_type_member_group_key UNIQUE (cooperative_id, period_type, member_group);


--
-- Name: fine_rules fine_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fine_rules
    ADD CONSTRAINT fine_rules_pkey PRIMARY KEY (id);


--
-- Name: journal_entries journal_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journal_entries
    ADD CONSTRAINT journal_entries_pkey PRIMARY KEY (id);


--
-- Name: journal_lines journal_lines_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journal_lines
    ADD CONSTRAINT journal_lines_pkey PRIMARY KEY (id);


--
-- Name: loan_borrowing_rules loan_borrowing_rules_loan_product_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_borrowing_rules
    ADD CONSTRAINT loan_borrowing_rules_loan_product_id_key UNIQUE (loan_product_id);


--
-- Name: loan_borrowing_rules loan_borrowing_rules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_borrowing_rules
    ADD CONSTRAINT loan_borrowing_rules_pkey PRIMARY KEY (id);


--
-- Name: loan_form_fees loan_form_fees_loan_product_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_form_fees
    ADD CONSTRAINT loan_form_fees_loan_product_id_key UNIQUE (loan_product_id);


--
-- Name: loan_form_fees loan_form_fees_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_form_fees
    ADD CONSTRAINT loan_form_fees_pkey PRIMARY KEY (id);


--
-- Name: loan_installment_overrides loan_installment_overrides_loan_id_effective_from_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_installment_overrides
    ADD CONSTRAINT loan_installment_overrides_loan_id_effective_from_key UNIQUE (loan_id, effective_from);


--
-- Name: loan_installment_overrides loan_installment_overrides_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_installment_overrides
    ADD CONSTRAINT loan_installment_overrides_pkey PRIMARY KEY (id);


--
-- Name: loan_repayments loan_repayments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_repayments
    ADD CONSTRAINT loan_repayments_pkey PRIMARY KEY (id);


--
-- Name: loans loans_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loans
    ADD CONSTRAINT loans_pkey PRIMARY KEY (id);


--
-- Name: member_aliases member_aliases_alias_cooperative_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_aliases
    ADD CONSTRAINT member_aliases_alias_cooperative_id_key UNIQUE (alias, cooperative_id);


--
-- Name: member_aliases member_aliases_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_aliases
    ADD CONSTRAINT member_aliases_pkey PRIMARY KEY (id);


--
-- Name: member_dues member_dues_member_id_product_id_effective_from_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_dues
    ADD CONSTRAINT member_dues_member_id_product_id_effective_from_key UNIQUE (member_id, product_id, effective_from);


--
-- Name: member_dues member_dues_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_dues
    ADD CONSTRAINT member_dues_pkey PRIMARY KEY (id);


--
-- Name: member_requests member_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_requests
    ADD CONSTRAINT member_requests_pkey PRIMARY KEY (id);


--
-- Name: members members_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_email_key UNIQUE (email);


--
-- Name: members members_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_pkey PRIMARY KEY (id);


--
-- Name: notices notices_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notices
    ADD CONSTRAINT notices_pkey PRIMARY KEY (id);


--
-- Name: password_reset_requests password_reset_requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_pkey PRIMARY KEY (id);


--
-- Name: products products_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (id);


--
-- Name: chart_of_accounts unique_code_per_cooperative; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chart_of_accounts
    ADD CONSTRAINT unique_code_per_cooperative UNIQUE (code, cooperative_id);


--
-- Name: members unique_member_number_per_coop; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT unique_member_number_per_coop UNIQUE (member_number, cooperative_id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_member_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_member_id_key UNIQUE (member_id);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_key UNIQUE (username);


--
-- Name: activity_log_coop_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX activity_log_coop_idx ON public.activity_log USING btree (cooperative_id, id DESC);


--
-- Name: activity_log_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX activity_log_user_idx ON public.activity_log USING btree (cooperative_id, username);


--
-- Name: member_requests_coop_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX member_requests_coop_idx ON public.member_requests USING btree (cooperative_id, status, created_at DESC);


--
-- Name: member_requests_member_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX member_requests_member_idx ON public.member_requests USING btree (member_id, created_at DESC);


--
-- Name: notices_coop_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX notices_coop_idx ON public.notices USING btree (cooperative_id, created_at DESC);


--
-- Name: one_pending_request_per_user; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX one_pending_request_per_user ON public.password_reset_requests USING btree (user_id) WHERE (status = 'pending'::text);


--
-- Name: unique_bank_account_per_coop; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX unique_bank_account_per_coop ON public.members USING btree (bank_account_number, cooperative_id) WHERE (bank_account_number IS NOT NULL);


--
-- Name: activity_log activity_log_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_log
    ADD CONSTRAINT activity_log_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id) ON DELETE SET NULL;


--
-- Name: activity_log activity_log_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activity_log
    ADD CONSTRAINT activity_log_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: chart_of_accounts chart_of_accounts_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.chart_of_accounts
    ADD CONSTRAINT chart_of_accounts_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: contributions contributions_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contributions
    ADD CONSTRAINT contributions_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: contributions contributions_loan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contributions
    ADD CONSTRAINT contributions_loan_id_fkey FOREIGN KEY (loan_id) REFERENCES public.loans(id) ON DELETE SET NULL;


--
-- Name: contributions contributions_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contributions
    ADD CONSTRAINT contributions_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id);


--
-- Name: contributions contributions_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.contributions
    ADD CONSTRAINT contributions_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: cooperative_logos cooperative_logos_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cooperative_logos
    ADD CONSTRAINT cooperative_logos_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id) ON DELETE CASCADE;


--
-- Name: cooperative_rules cooperative_rules_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cooperative_rules
    ADD CONSTRAINT cooperative_rules_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: cooperative_rules cooperative_rules_fine_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cooperative_rules
    ADD CONSTRAINT cooperative_rules_fine_product_id_fkey FOREIGN KEY (fine_product_id) REFERENCES public.products(id) ON DELETE SET NULL;


--
-- Name: cooperative_rules cooperative_rules_form_fee_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cooperative_rules
    ADD CONSTRAINT cooperative_rules_form_fee_product_id_fkey FOREIGN KEY (form_fee_product_id) REFERENCES public.products(id) ON DELETE SET NULL;


--
-- Name: fine_rules fine_rules_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fine_rules
    ADD CONSTRAINT fine_rules_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: journal_entries journal_entries_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journal_entries
    ADD CONSTRAINT journal_entries_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: journal_lines journal_lines_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journal_lines
    ADD CONSTRAINT journal_lines_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.chart_of_accounts(id);


--
-- Name: journal_lines journal_lines_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journal_lines
    ADD CONSTRAINT journal_lines_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: journal_lines journal_lines_journal_entry_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.journal_lines
    ADD CONSTRAINT journal_lines_journal_entry_id_fkey FOREIGN KEY (journal_entry_id) REFERENCES public.journal_entries(id) ON DELETE CASCADE;


--
-- Name: loan_borrowing_rules loan_borrowing_rules_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_borrowing_rules
    ADD CONSTRAINT loan_borrowing_rules_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: loan_borrowing_rules loan_borrowing_rules_loan_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_borrowing_rules
    ADD CONSTRAINT loan_borrowing_rules_loan_product_id_fkey FOREIGN KEY (loan_product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: loan_form_fees loan_form_fees_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_form_fees
    ADD CONSTRAINT loan_form_fees_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: loan_form_fees loan_form_fees_loan_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_form_fees
    ADD CONSTRAINT loan_form_fees_loan_product_id_fkey FOREIGN KEY (loan_product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: loan_installment_overrides loan_installment_overrides_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_installment_overrides
    ADD CONSTRAINT loan_installment_overrides_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: loan_installment_overrides loan_installment_overrides_loan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_installment_overrides
    ADD CONSTRAINT loan_installment_overrides_loan_id_fkey FOREIGN KEY (loan_id) REFERENCES public.loans(id) ON DELETE CASCADE;


--
-- Name: loan_repayments loan_repayments_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_repayments
    ADD CONSTRAINT loan_repayments_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: loan_repayments loan_repayments_loan_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loan_repayments
    ADD CONSTRAINT loan_repayments_loan_id_fkey FOREIGN KEY (loan_id) REFERENCES public.loans(id);


--
-- Name: loans loans_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loans
    ADD CONSTRAINT loans_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: loans loans_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loans
    ADD CONSTRAINT loans_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id);


--
-- Name: loans loans_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.loans
    ADD CONSTRAINT loans_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);


--
-- Name: member_aliases member_aliases_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_aliases
    ADD CONSTRAINT member_aliases_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: member_aliases member_aliases_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_aliases
    ADD CONSTRAINT member_aliases_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;


--
-- Name: member_dues member_dues_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_dues
    ADD CONSTRAINT member_dues_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: member_dues member_dues_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_dues
    ADD CONSTRAINT member_dues_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;


--
-- Name: member_dues member_dues_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_dues
    ADD CONSTRAINT member_dues_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;


--
-- Name: member_requests member_requests_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_requests
    ADD CONSTRAINT member_requests_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: member_requests member_requests_decided_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_requests
    ADD CONSTRAINT member_requests_decided_by_fkey FOREIGN KEY (decided_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: member_requests member_requests_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.member_requests
    ADD CONSTRAINT member_requests_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id) ON DELETE CASCADE;


--
-- Name: members members_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.members
    ADD CONSTRAINT members_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: notices notices_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notices
    ADD CONSTRAINT notices_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: notices notices_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notices
    ADD CONSTRAINT notices_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: password_reset_requests password_reset_requests_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: password_reset_requests password_reset_requests_resolved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_resolved_by_fkey FOREIGN KEY (resolved_by) REFERENCES public.users(id) ON DELETE SET NULL;


--
-- Name: password_reset_requests password_reset_requests_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.password_reset_requests
    ADD CONSTRAINT password_reset_requests_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;


--
-- Name: products products_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: products products_interest_product_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_interest_product_id_fkey FOREIGN KEY (interest_product_id) REFERENCES public.products(id) ON DELETE SET NULL;


--
-- Name: products products_linked_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_linked_account_id_fkey FOREIGN KEY (linked_account_id) REFERENCES public.chart_of_accounts(id);


--
-- Name: settings settings_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: settings settings_default_cash_account_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_default_cash_account_id_fkey FOREIGN KEY (default_cash_account_id) REFERENCES public.chart_of_accounts(id);


--
-- Name: users users_cooperative_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_cooperative_id_fkey FOREIGN KEY (cooperative_id) REFERENCES public.cooperatives(id);


--
-- Name: users users_member_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_member_id_fkey FOREIGN KEY (member_id) REFERENCES public.members(id);


--
-- PostgreSQL database dump complete
--

\unrestrict Wn5dWNkZ7luC5YrY0GEAdAycKK0trmRMJbsIDoOuU7Fhl8jVL0GlCLNEWwRT76m

