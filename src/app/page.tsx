
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Upload } from "tus-js-client";
import { createClient } from "@/Lib/supabase/Client";

const supabase = createClient();

type App = {
  id: string;
  name: string;
  category: string | null;
  icon: string | null;
  description: string | null;
  lifetime: number | null;
  monthly: number | null;
  color: string | null;
  tag: string | null;
  image_url: string | null;
image_urls?: string[] | null;
app_url?: string | null;
};

type Affiliate = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  image_url: string | null;
  price: number | null;
  affiliate_url: string;
  tag: string | null;
};

type SocialLink = {
  id: string;
  platform: string;
  title: string;
  url: string;
  icon: string | null;
};

type Advisor = {
  id: string;
  advisor_name: string;
  photo_url: string | null;
  company_name: string | null;
  position: string | null;
  phone: string | null;
  messenger_url: string | null;
  facebook_url: string | null;
  bio: string | null;
};

type InsuranceProduct = {
  id: string;
  advisor_id: string | null;
  name: string;
  description: string | null;
  category: string | null;
  image_url: string | null;
  inquiry_url: string | null;
};

type Promotion = {
  id: string;
  business_name: string;
  title: string;
  description: string | null;
  image_url: string | null;
  destination_url: string | null;
  package_name: string | null;
};

type MusicOrderForm = {
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  package_name: string;
  song_title: string;
  song_concept: string;
  lyrics_option: string;
  client_lyrics: string;
  release_assistance: boolean;
  release_method: string;
  royalty_option: string;
};
type MusicReleaseTrack = {
  song_title: string;
  version: string;
  genre: string;
  language: string;
  is_explicit: boolean;
  target_release_date: string;
  previous_release_info: string;
  songwriter_names: string;
  composer_names: string;
  lyricist_names: string;
  producer_credits: string;
  other_credits: string;
  featured_artist: string;
  lyrics: string;
};

type MusicReleaseForm = {
  customer_name: string;
  release_email: string;
  customer_phone: string;
  package_name: string;
  royalty_option: "client_80_adcreative_20" | "split_50_50";
  google_drive_url: string;
  artwork_brief: string;
  artwork_reference_urls: string;
  tracks: MusicReleaseTrack[];
  terms_accepted: boolean;
};
const musicPackages = [
  {
    name: "Basic AI Song",
    price: 199,
    description: "A simple AI-generated song based on your idea.",
    features: [
      "AI-generated song",
      "Client provides song idea",
      "MP3 output",
    ],
    release: "+₱299 optional",
    popular: false,
  },
  {
    name: "Custom AI Song",
    price: 499,
    description: "A more personalized song made around your concept.",
    features: [
      "Personalized lyrics assistance",
      "Custom music style",
      "AI vocals",
      "MP3 output",
      "1 revision",
    ],
    release: "+₱299 optional",
    popular: true,
  },
  {
    name: "Premium AI Song",
    price: 849,
    description: "A complete personalized AI-assisted music package.",
    features: [
      "Custom song concept",
      "Lyrics creation",
      "AI vocals and instrumental",
      "WAV + MP3",
      "Basic cover artwork",
      "3 revisions",
    ],
    release: "Optional — Included",
    popular: false,
  },
];

const initialMusicOrder: MusicOrderForm = {
  customer_name: "",
  customer_email: "",
  customer_phone: "",
  package_name: "Basic AI Song",
  song_title: "",
  song_concept: "",
  lyrics_option: "own_lyrics",
  client_lyrics: "",
  release_assistance: false,
  release_method: "client_account",
  royalty_option: "client_100",
};


const musicReleaseOnlyPackages = [
  { name: "1 Song", song_count: 1, price: 250 },
  { name: "3 Songs", song_count: 3, price: 699 },
  { name: "5 Songs", song_count: 5, price: 999 },
  { name: "8 Songs", song_count: 8, price: 1499 },
  { name: "10 Songs", song_count: 10, price: 1799 },
  { name: "12 Songs", song_count: 12, price: 1999 },
];

const createEmptyReleaseTrack = (): MusicReleaseTrack => ({
  song_title: "",
  version: "",
  genre: "",
  language: "English",
  is_explicit: false,
  target_release_date: "",
  previous_release_info: "",
  songwriter_names: "",
  composer_names: "",
  lyricist_names: "",
  producer_credits: "",
  other_credits: "",
  featured_artist: "",
  lyrics: "",
});

const initialMusicReleaseForm: MusicReleaseForm = {
  customer_name: "",
  release_email: "",
  customer_phone: "",
  package_name: "1 Song",
  royalty_option: "client_80_adcreative_20",
  google_drive_url: "",
  artwork_brief: "",
  artwork_reference_urls: "",
  tracks: [createEmptyReleaseTrack()],
  terms_accepted: false,
};


export default function Home() {
  const [apps, setApps] = useState<App[]>([]);
  const [affiliates, setAffiliates] = useState<Affiliate[]>([]);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([]);
  const [advisors, setAdvisors] = useState<Advisor[]>([]);
  const [insuranceProducts, setInsuranceProducts] = useState<InsuranceProduct[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All Products");
const [expandedAppId, setExpandedAppId] = useState<string | null>(null);
const [selectedGalleryImages, setSelectedGalleryImages] = useState<Record<string, number>>({});
  const [selectedMusic, setSelectedMusic] = useState("playlist");
  const [selectedMusicPackage, setSelectedMusicPackage] = useState<string | null>(null);

  const [musicOrder, setMusicOrder] = useState<MusicOrderForm>(initialMusicOrder);
  const [musicOrderLoading, setMusicOrderLoading] = useState(false);
  const [musicOrderMessage, setMusicOrderMessage] = useState("");
  const [musicOrderError, setMusicOrderError] = useState("");
  const [musicOrderReference, setMusicOrderReference] = useState("");
  const [musicOrderTotal, setMusicOrderTotal] = useState<number | null>(null);
const [musicReleaseForm, setMusicReleaseForm] =
  useState<MusicReleaseForm>(initialMusicReleaseForm);

const [musicReleaseLoading, setMusicReleaseLoading] = useState(false);
const [musicReleaseError, setMusicReleaseError] = useState("");
const [musicReleaseMessage, setMusicReleaseMessage] = useState("");
const [musicReleaseAudioFile, setMusicReleaseAudioFile] =
  useState<File | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [currentUser, setCurrentUser] = useState<{ email?: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  const [formLoading, setFormLoading] = useState(false);
  const [formMessage, setFormMessage] = useState("");
  const [formError, setFormError] = useState("");

  const [promotionForm, setPromotionForm] = useState({
    business_name: "",
    contact_name: "",
    email: "",
    phone: "",
    description: "",
    image_url: "",
    website_url: "",
    social_media_url: "",
    package_name: "Business Promotion",
  });

  // FETCH WEBSITE DATA
  useEffect(() => {
    async function fetchWebsiteData() {
      setLoading(true);
      setError("");

      const results = await Promise.all([
        supabase.from("apps").select("*").order("created_at", { ascending: false }),
        supabase.from("affiliate_products").select("*").eq("is_active", true).order("created_at", { ascending: false }),
        supabase.from("social_links").select("*").eq("is_active", true).order("sort_order", { ascending: true }),
        supabase.from("insurance_advisors").select("*").eq("is_active", true).order("created_at", { ascending: false }),
        supabase.from("insurance_products").select("*").eq("is_active", true).order("created_at", { ascending: false }),
        supabase.from("promoted_businesses").select("*").eq("is_active", true).order("created_at", { ascending: false }),
      ]);

      const [
        appsResult,
        affiliatesResult,
        socialResult,
        advisorsResult,
        insuranceResult,
        promotionsResult,
      ] = results;

      if (appsResult.error) {
        setError(appsResult.error.message);
      } else {
        setApps((appsResult.data ?? []) as App[]);
      }

      if (!affiliatesResult.error) setAffiliates((affiliatesResult.data ?? []) as Affiliate[]);
      if (!socialResult.error) setSocialLinks((socialResult.data ?? []) as SocialLink[]);
      if (!advisorsResult.error) setAdvisors((advisorsResult.data ?? []) as Advisor[]);
      if (!insuranceResult.error) setInsuranceProducts((insuranceResult.data ?? []) as InsuranceProduct[]);
      if (!promotionsResult.error) setPromotions((promotionsResult.data ?? []) as Promotion[]);

      setLoading(false);
    }

    fetchWebsiteData();
  }, []);

  // CUSTOMER LOGIN STATUS
  useEffect(() => {
    let mounted = true;

    async function checkCustomerLogin() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (mounted) {
        setCurrentUser(user ? { email: user.email } : null);

        if (user?.email) {
          setMusicOrder((previous) => ({
            ...previous,
            customer_email: previous.customer_email || user.email || "",
          }));
        }

        setAuthLoading(false);
      }
    }

    checkCustomerLogin();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setCurrentUser(session?.user ? { email: session.user.email } : null);

        if (session?.user?.email) {
          setMusicOrder((previous) => ({
            ...previous,
            customer_email: previous.customer_email || session.user.email || "",
          }));
        }

        setAuthLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const categories = [
    "All Products",
    ...Array.from(new Set(apps.map((app) => app.category).filter(Boolean) as string[])),
  ];

  const filteredApps = apps.filter((app) => {
    const searchText = search.toLowerCase();

    const matchesSearch =
      app.name.toLowerCase().includes(searchText) ||
      (app.description ?? "").toLowerCase().includes(searchText);

    const matchesCategory =
      category === "All Products" || app.category === category;

    return matchesSearch && matchesCategory;
  });

  // MUSIC PACKAGE PRICING
  const selectedPackage = musicPackages.find(
    (item) => item.name === selectedMusicPackage
  );

  const musicBasePrice = selectedPackage?.price ?? 0;

  const isPremiumPackage =
    musicOrder.package_name === "Premium AI Song";

  // Only shared royalty arrangements automatically require assistance.
  const isSharedRoyalty =
    musicOrder.royalty_option === "client_80_producer_20" ||
    musicOrder.royalty_option === "split_50_50";

  const requiresReleaseAssistance = isSharedRoyalty;

  // Premium assistance is optional and costs ₱0.
  // Basic and Custom assistance costs ₱299 when selected.
  const musicReleaseFee =
    musicOrder.release_assistance && !isPremiumPackage
      ? 299
      : 0;

  const musicTotalPrice = musicBasePrice + musicReleaseFee;

  // UPDATE MUSIC ORDER FIELD
  function updateMusicOrder<K extends keyof MusicOrderForm>(
    field: K,
    value: MusicOrderForm[K]
  ) {
    setMusicOrder((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  // SELECT ROYALTY ARRANGEMENT
  function chooseRoyaltyArrangement(value: string) {
    const isShared =
      value === "client_80_producer_20" ||
      value === "split_50_50";

    setMusicOrder((previous) => ({
      ...previous,
      royalty_option: value,

      release_method:
        value === "client_100"
          ? "client_account"
          : value === "discuss"
            ? "not_sure"
            : "adcreativeph_account",

      // Automatically selected ONLY for 80/20 and 50/50.
      release_assistance: isShared,
    }));

    setMusicOrderMessage("");
    setMusicOrderError("");
    setMusicOrderReference("");
    setMusicOrderTotal(null);
  }

  // SELECT MUSIC PACKAGE
  function chooseMusicPackage(packageName: string) {
    const selected = musicPackages.find(
      (item) => item.name === packageName
    );

    if (!selected) return;

    if (selectedMusicPackage === packageName) {
      setSelectedMusicPackage(null);
      return;
    }

    setSelectedMusicPackage(packageName);

    setMusicOrder((previous) => {
      const isShared =
        previous.royalty_option === "client_80_producer_20" ||
        previous.royalty_option === "split_50_50";

      return {
        ...previous,
        package_name: packageName,

        lyrics_option:
          packageName === "Basic AI Song"
            ? "own_lyrics"
            : previous.lyrics_option,

        client_lyrics:
          packageName === "Basic AI Song" &&
          previous.lyrics_option === "create_lyrics"
            ? ""
            : previous.client_lyrics,

        // Package selection does not force assistance.
        // Only shared royalty arrangements do.
        release_assistance: isShared,
      };
    });

    setMusicOrderMessage("");
    setMusicOrderError("");
    setMusicOrderReference("");
    setMusicOrderTotal(null);
  }

  // SUBMIT AI MUSIC ORDER
  async function submitMusicOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setMusicOrderLoading(true);
    setMusicOrderMessage("");
    setMusicOrderError("");
    setMusicOrderReference("");
    setMusicOrderTotal(null);

    if (!selectedMusicPackage) {
      setMusicOrderError("Please select a music package first.");
      setMusicOrderLoading(false);
      return;
    }

    if (
      musicOrder.package_name === "Basic AI Song" &&
      musicOrder.lyrics_option === "create_lyrics"
    ) {
      setMusicOrderError(
        "Lyrics creation is not included in the Basic AI Song package."
      );
      setMusicOrderLoading(false);
      return;
    }

    if (
      musicOrder.lyrics_option === "own_lyrics" &&
      !musicOrder.client_lyrics.trim()
    ) {
      setMusicOrderError("Please provide your lyrics.");
      setMusicOrderLoading(false);
      return;
    }

    const isShared =
      musicOrder.royalty_option === "client_80_producer_20" ||
      musicOrder.royalty_option === "split_50_50";

    // Force assistance only for shared royalty arrangements.
    const finalReleaseAssistance = isShared
      ? true
      : musicOrder.release_assistance;

    const payload = {
      ...musicOrder,
      package_name: selectedMusicPackage,
      release_assistance: finalReleaseAssistance,

      release_method:
        musicOrder.royalty_option === "client_100"
          ? "client_account"
          : musicOrder.royalty_option === "discuss"
            ? "not_sure"
            : "adcreativeph_account",
    };

    try {
      const response = await fetch("/api/create-music-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to submit your music order."
        );
      }

      if (!result.order_id) {
        throw new Error(
          "Order was created but no order reference was returned."
        );
      }

      // REDIRECT CUSTOMER TO PAYMENT PAGE
      window.location.href = `/music-payment?order_id=${encodeURIComponent(
        result.order_id
      )}`;

      return;
    } catch (err) {
      setMusicOrderError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setMusicOrderLoading(false);
    }
  }
// MUSIC RELEASE ONLY - SELECT PACKAGE
function chooseMusicReleasePackage(packageName: string) {
  const selected = musicReleaseOnlyPackages.find(
    (item) => item.name === packageName
  );

  if (!selected) return;

  setMusicReleaseForm((previous) => ({
    ...previous,
    package_name: packageName,
    tracks: Array.from(
      { length: selected.song_count },
      (_, index) =>
        previous.tracks[index] ?? createEmptyReleaseTrack()
    ),
  }));

  setMusicReleaseAudioFile(null);
  setMusicReleaseError("");
  setMusicReleaseMessage("");
}

// MUSIC RELEASE ONLY - UPDATE TRACK
function updateMusicReleaseTrack(
  index: number,
  field: keyof MusicReleaseTrack,
  value: string | boolean
) {
  setMusicReleaseForm((previous) => ({
    ...previous,
    tracks: previous.tracks.map((track, trackIndex) =>
      trackIndex === index
        ? { ...track, [field]: value }
        : track
    ),
  }));
}

  // MUSIC RELEASE ONLY - SUBMIT ORDER
  async function submitMusicReleaseOrder(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setMusicReleaseLoading(true);
    setMusicReleaseError("");
    setMusicReleaseMessage("");

    try {
      if (!currentUser?.email) {
        throw new Error("Please log in to your verified customer account.");
      }

      if (!musicReleaseForm.customer_name.trim()) {
        throw new Error("Please enter your full name.");
      }

      const selectedPackage = musicReleaseOnlyPackages.find(
        (item) => item.name === musicReleaseForm.package_name
      );

      if (!selectedPackage) {
        throw new Error("Please select a valid package.");
      }

      if (
        musicReleaseForm.tracks.length !== selectedPackage.song_count
      ) {
        throw new Error("Please complete all track information.");
      }

      for (let index = 0; index < musicReleaseForm.tracks.length; index++) {
        const track = musicReleaseForm.tracks[index];

        if (
          !track.song_title.trim() ||
          !track.genre.trim() ||
          !track.language.trim() ||
          !track.songwriter_names.trim()
        ) {
          throw new Error(
            `Please complete the required information for Track ${index + 1}.`
          );
        }
      }

      const isSingleSong = selectedPackage.song_count === 1;

      if (isSingleSong && !musicReleaseAudioFile) {
        throw new Error("Please select your finished audio file.");
      }

      if (!isSingleSong) {
        const driveUrl = musicReleaseForm.google_drive_url.trim();

        if (!/^https:\/\/drive\.google\.com\/drive\/folders\/[^/?#]+/.test(driveUrl)) {
          throw new Error("Please provide a valid Google Drive folder link.");
        }
      }

      if (!musicReleaseForm.terms_accepted) {
        throw new Error("Please accept the Music Release Only terms.");
      }

      const audioFile = musicReleaseAudioFile;

      const payload = {
        customer_name: musicReleaseForm.customer_name.trim(),
        customer_phone: musicReleaseForm.customer_phone.trim(),
        release_email: musicReleaseForm.release_email.trim().toLowerCase(),
        package_name: musicReleaseForm.package_name,
        royalty_option: musicReleaseForm.royalty_option,
        google_drive_url: musicReleaseForm.google_drive_url.trim(),
        artwork_brief: musicReleaseForm.artwork_brief.trim(),
        artwork_reference_urls:
          musicReleaseForm.artwork_reference_urls
            .split(/[\n,]+/)
            .map((url) => url.trim())
            .filter(Boolean),
        terms_accepted: true,
        tracks: musicReleaseForm.tracks.map((track) => ({
          ...track,
          ...(isSingleSong && audioFile
            ? {
                file_name: audioFile.name,
                file_size: audioFile.size,
                content_type: audioFile.type,
              }
            : {}),
        })),
      };

      // CREATE ORDER
      const response = await fetch("/api/create-music-release-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok || !result.success || !result.order_id) {
        throw new Error(
          result.error || "Unable to create your Music Release order."
        );
      }

      // SINGLE SONG - SECURE AUDIO UPLOAD
      if (isSingleSong && audioFile) {
        const { data: sessionData, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError || !sessionData.session?.access_token) {
          throw new Error("Your login session expired. Please log in again.");
        }

        const uploadRequest = async (
          action: "prepare_upload" | "complete_upload",
          extra: Record<string, unknown> = {}
        ) => {
          const uploadResponse = await fetch("/api/music-release-upload", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              action,
              order_id: result.order_id,
              track_number: 1,
              ...extra,
            }),
          });

          const uploadResult = await uploadResponse.json();

          if (!uploadResponse.ok || !uploadResult.success) {
            throw new Error(
              uploadResult.error || "Audio upload verification failed."
            );
          }

          return uploadResult;
        };

        const prepared = await uploadRequest("prepare_upload", {
          file_name: audioFile.name,
          file_size: audioFile.size,
          content_type: audioFile.type,
        });

        const { error: uploadError } = await supabase.storage
  .from(prepared.bucket)
  .uploadToSignedUrl(
    prepared.path,
    prepared.token,
    audioFile,
    {
      contentType: prepared.content_type,
      cacheControl: "3600",
    }
  );

if (uploadError) {
  throw new Error(`Audio upload failed: ${uploadError.message}`);
}

        await uploadRequest("complete_upload", {
          file_size: audioFile.size,
        });
      }

      // REDIRECT TO SEPARATE MUSIC RELEASE PAYMENT PAGE
      window.location.href =
        `/music-release-payment?order_id=${encodeURIComponent(result.order_id)}`;

    } catch (error) {
      setMusicReleaseError(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred."
      );
    } finally {
      setMusicReleaseLoading(false);
    }
  }

  // CUSTOMER LOGOUT
  async function handleCustomerLogout() {
    const confirmed = window.confirm("Are you sure you want to log out?");
    if (!confirmed) return;

    setLoggingOut(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      alert("Logout failed: " + error.message);
      setLoggingOut(false);
      return;
    }

    setCurrentUser(null);
    setLoggingOut(false);
  }

  // PROMOTION REQUEST
  async function submitPromotionRequest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setFormLoading(true);
    setFormMessage("");
    setFormError("");

    const { error } = await supabase.from("promotion_requests").insert({
      ...promotionForm,
      status: "pending",
    });

    if (error) {
      setFormError("Hindi naipadala ang request. " + error.message);
    } else {
      setFormMessage(
        "Salamat! Natanggap na namin ang iyong promotion request. Susuriin ito ng aming team."
      );

      setPromotionForm({
        business_name: "",
        contact_name: "",
        email: "",
        phone: "",
        description: "",
        image_url: "",
        website_url: "",
        social_media_url: "",
        package_name: "Business Promotion",
      });
    }

    setFormLoading(false);
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-emerald-50 text-slate-800">
      {/* NAVIGATION */}
      <nav className="sticky top-0 z-50 border-b border-pink-100 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-3">
          <a href="#" className="text-xl font-black tracking-tight">
            AD<span className="text-emerald-900">Creative</span>
            <span className="ml-2 text-xs font-medium text-slate-400">PH</span>
          </a>

          <div className="hidden flex-wrap gap-6 text-sm font-medium text-slate-600 lg:flex">
            <a href="#music-production" className="hover:text-emerald-900">AI Music</a>
            <a href="#apps" className="hover:text-emerald-900">Digital Products</a>
            <a href="#affiliates" className="hover:text-emerald-900">Affiliate</a>
            <a href="#insurance" className="hover:text-emerald-900">Insurance</a>
            <a href="#promotions" className="hover:text-emerald-900">Promotions</a>
            <a href="#about" className="hover:text-emerald-900">About</a>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!authLoading && (
              currentUser ? (
                <>
                  <a href="/customer-dashboard" className="rounded-xl border border-emerald-800 px-4 py-2 text-sm font-bold text-emerald-900 transition hover:bg-emerald-50">
                    My Dashboard
                  </a>
                  <a href="/customer-profile" className="rounded-xl bg-emerald-900 px-4 py-2 text-sm font-bold text-white shadow-md transition hover:bg-emerald-950">
                    My Profile
                  </a>
                  <button onClick={handleCustomerLogout} disabled={loggingOut} className="rounded-xl px-3 py-2 text-sm font-semibold text-red-600 transition hover:bg-pink-50 disabled:opacity-50">
                    {loggingOut ? "Logging out..." : "Logout"}
                  </button>
                </>
              ) : (
                <>
                  <a href="/customer-login" className="rounded-xl border border-emerald-800 px-4 py-2 text-sm font-bold text-emerald-900 transition hover:bg-emerald-50">
                    Customer Login
                  </a>
                  <a href="/register" className="rounded-xl bg-emerald-900 px-4 py-2 text-sm font-bold text-white shadow-md transition hover:bg-emerald-950">
                    Customer Sign Up
                  </a>
                </>
              )
            )}

            <a href="/login" className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-500 transition hover:bg-pink-50">
              Admin
            </a>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="relative overflow-hidden px-6 py-10 text-center md:py-14">
        <div className="pointer-events-none absolute -left-32 top-0 h-64 w-64 rounded-full bg-pink-200/50 blur-[90px]" />
        <div className="pointer-events-none absolute -right-32 top-5 h-64 w-64 rounded-full bg-emerald-200/50 blur-[90px]" />

        <div className="relative mx-auto max-w-4xl">
          <span className="inline-block rounded-full border border-emerald-200 bg-white/80 px-4 py-1.5 text-xs font-semibold text-emerald-900 shadow-sm">
            ✨ Your Digital Marketplace
          </span>

          <h1 className="mt-4 text-3xl font-black leading-tight tracking-tight md:text-5xl">
            Discover Digital Products.
            <br />
            <span className="bg-gradient-to-r from-pink-500 via-rose-400 to-emerald-900 bg-clip-text text-transparent">
              Create. Grow. Succeed.
            </span>
          </h1>

          <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-600 md:text-base">
            Discover digital products, business tools, affiliate finds,
            insurance services, and opportunities to promote your business.
          </p>

          <a href="#apps" className="mt-5 inline-block rounded-xl bg-gradient-to-r from-emerald-950 to-emerald-800 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/25 transition hover:-translate-y-1">
            Explore Products →
          </a>

          <div className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500 md:text-sm">
            <span>✓ Digital Downloads</span>
            <span>✓ Affiliate Finds</span>
            <span>✓ Business Opportunities</span>
          </div>
        </div>
      </section>

      {/* MUSIC LOUNGE */}
      <section className="bg-[#101010] px-4 py-5 text-white">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#1DB954]">
                ADCreativePH Entertainment
              </p>
              <h2 className="mt-0.5 text-xl font-black">Music Lounge 🎵</h2>
              <p className="mt-0.5 text-[11px] text-gray-400">
                Enjoy music from our featured artists.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { id: "lyra", label: "🌴 Lyra Verse" },
                { id: "donum", label: "🎤 Donum Music" },
                { id: "playlist", label: "🎧 Playlist" },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedMusic(item.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                    selectedMusic === item.id
                      ? "border-[#1DB954] bg-[#1DB954] text-black"
                      : "border-white/20 bg-white/5 text-white hover:bg-white/10"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 overflow-hidden rounded-lg border border-white/10 bg-[#181818] p-1.5">
            <iframe
              key={selectedMusic}
              src={
                selectedMusic === "lyra"
                  ? "https://open.spotify.com/embed/artist/64Ec92WO2v3N6vTRdPKy2f?utm_source=generator"
                  : selectedMusic === "donum"
                    ? "https://open.spotify.com/embed/artist/5bpkFYSwv2hxVKono6yf0e?utm_source=generator"
                    : "https://open.spotify.com/embed/playlist/7DWbVDLTjE7k8r2Dj2Z0Dc?utm_source=generator"
              }
              width="100%"
              height="152"
              frameBorder="0"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
              className="rounded-md"
              title="Spotify Music Player"
            />
          </div>

          <p className="mt-1 text-center text-[10px] text-gray-500">Powered by Spotify.</p>
        </div>
      </section>

      {/* AI MUSIC PRODUCTION */}
      <section id="music-production" className="border-b border-pink-100 bg-gradient-to-br from-white via-pink-50/60 to-emerald-50 px-6 py-14 md:py-16">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex rounded-full border border-emerald-200 bg-white px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-emerald-900 shadow-sm">
              🎵 AI Music Services
            </span>
            <h2 className="mt-4 text-3xl font-black md:text-4xl">Turn Your Ideas Into Songs</h2>
            <p className="mt-4 text-sm leading-7 text-slate-600 md:text-base">
              Have a song idea, a personal story, or lyrics you'd like to turn into music?
              Let us help bring your ideas to life through AI-assisted music production.
            </p>
          </div>

          {/* PACKAGE CARDS */}
          <div className="mt-9 grid items-stretch gap-6 md:grid-cols-3">
            {musicPackages.map((item) => (
              <article
                key={item.name}
                className={`relative flex flex-col rounded-3xl border bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl ${
                  item.popular ? "border-emerald-500 ring-2 ring-emerald-100" : "border-pink-100"
                }`}
              >
                {item.popular && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-emerald-900 px-4 py-1 text-xs font-bold text-white shadow-md">
                    Best Value
                  </span>
                )}

                <div>
                  <h3 className="text-xl font-black text-slate-800">{item.name}</h3>
                  <p className="mt-2 min-h-12 text-sm leading-6 text-slate-500">{item.description}</p>
                  <p className="mt-5 text-4xl font-black text-emerald-950">
                    ₱{item.price.toLocaleString("en-PH")}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">One-time production payment</p>
                </div>

                <div className="my-6 border-t border-pink-100 pt-5">
                  <p className="mb-3 text-sm font-bold text-slate-700">What's included:</p>
                  <ul className="space-y-3">
                    {item.features.map((feature) => (
                      <li key={feature} className="flex gap-2 text-sm text-slate-600">
                        <span className="font-bold text-emerald-700">✓</span>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-auto rounded-xl bg-emerald-50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                    Music Release Assistance
                  </p>
                  <p className="mt-1 text-sm font-bold text-emerald-950">{item.release}</p>
                </div>


<button
  type="button"
  onClick={() => {
    fetch("/api/track-click", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "ai_music_service",
        id: item.name,
      }),
      keepalive: true,
    }).catch((error) => {
      console.error("AI Music click tracking failed:", error);
    });

    chooseMusicPackage(item.name);
  }}
  className={`mt-5 block w-full rounded-xl py-3 text-center text-sm font-bold transition ${
    item.popular
      ? "bg-emerald-950 text-white hover:bg-emerald-900"
      : "border border-emerald-900 text-emerald-950 hover:bg-emerald-50"
  }`}
>
  {selectedMusicPackage === item.name ? "Hide Details ↑" : "Select Package →"}
</button>
              </article>
            ))}
          </div>

          {/* DETAILS AND ORDER FORM */}
          {selectedMusicPackage && (
            <div id="music-order-info" className="mt-10 scroll-mt-24 rounded-3xl border border-pink-100 bg-white p-6 shadow-lg md:p-9">
              <div className="flex flex-col items-start justify-between gap-4 border-b border-pink-100 pb-6 sm:flex-row sm:items-center">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-emerald-900">
                    Your Selected Package
                  </p>
                  <h3 className="mt-2 text-2xl font-black md:text-3xl">{selectedMusicPackage}</h3>
                  <p className="mt-1 text-sm text-slate-500">{selectedPackage?.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMusicPackage(null)}
                  className="rounded-xl border border-pink-200 px-4 py-2 text-sm font-bold text-slate-600 transition hover:bg-pink-50"
                >
                  Close Details ✕
                </button>
              </div>

              {/* LYRICS OPTIONS */}
              <div className="mt-7">
                <div className="mx-auto max-w-3xl text-center">
                  <p className="text-xs font-bold uppercase tracking-widest text-emerald-900">
                    Your Song, Your Choice
                  </p>
                  <h3 className="mt-2 text-2xl font-black md:text-3xl">
                    Who Will Provide the Lyrics?
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-slate-500">
                    You can submit your own lyrics or let our producer create lyrics
                    based on your story, idea, or message. The available lyric service
                    depends on your selected package.
                  </p>
                </div>

                <div className="mt-6 grid gap-5 md:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => updateMusicOrder("lyrics_option", "own_lyrics")}
                    className={`rounded-2xl border p-5 text-left transition ${
                      musicOrder.lyrics_option === "own_lyrics"
                        ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-100"
                        : "border-pink-100 bg-pink-50/50 hover:border-emerald-300"
                    }`}
                  >
                    <div className="text-3xl">📝</div>
                    <h4 className="mt-3 font-black text-slate-800">I Will Provide My Own Lyrics</h4>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      Send your completed lyrics and we'll help turn them into an AI-assisted song.
                    </p>
                    {musicOrder.lyrics_option === "own_lyrics" && (
                      <p className="mt-3 text-xs font-bold text-emerald-800">✓ Selected</p>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={selectedMusicPackage === "Basic AI Song"}
                    onClick={() => updateMusicOrder("lyrics_option", "create_lyrics")}
                    className={`rounded-2xl border p-5 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      musicOrder.lyrics_option === "create_lyrics"
                        ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-100"
                        : "border-pink-100 bg-pink-50/50 hover:border-emerald-300"
                    }`}
                  >
                    <div className="text-3xl">✍️</div>
                    <h4 className="mt-3 font-black text-slate-800">Create Lyrics For Me</h4>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      Share your story, idea, dedication, or message. Our producer
                      will help create personalized lyrics according to the selected package.
                    </p>
                    {selectedMusicPackage === "Basic AI Song" ? (
                      <p className="mt-3 text-xs font-bold text-amber-700">Not included in Basic Package</p>
                    ) : musicOrder.lyrics_option === "create_lyrics" ? (
                      <p className="mt-3 text-xs font-bold text-emerald-800">✓ Selected</p>
                    ) : null}
                  </button>
                </div>

                {musicOrder.lyrics_option === "own_lyrics" && (
                  <div className="mt-5">
                    <label className="mb-2 block text-sm font-bold text-slate-700">Your Lyrics *</label>
                    <textarea
                      required
                      rows={6}
                      maxLength={10000}
                      value={musicOrder.client_lyrics}
                      onChange={(e) => updateMusicOrder("client_lyrics", e.target.value)}
                      placeholder="Paste your song lyrics here..."
                      className="w-full rounded-xl border border-pink-200 px-4 py-3 text-sm outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
                    />
                    <p className="mt-1 text-right text-xs text-slate-400">
                      {musicOrder.client_lyrics.length}/10000 characters
                    </p>
                  </div>
                )}

                {musicOrder.lyrics_option === "create_lyrics" && (
                  <div className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">
                    Please describe your story, message, or dedication in the Song Concept
                    field below. Our producer will use it as the basis for the lyrics.
                  </div>
                )}

                {selectedMusicPackage === "Basic AI Song" && (
                  <p className="mt-4 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                    <strong>Basic Package:</strong> This package is based on the song
                    idea and lyrics provided by the client. Personalized lyric writing
                    is not included.
                  </p>
                )}

                {selectedMusicPackage === "Custom AI Song" && (
                  <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">
                    <strong>Custom Package:</strong> Includes personalized lyrics
                    assistance based on your concept or story.
                  </p>
                )}

                {selectedMusicPackage === "Premium AI Song" && (
                  <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-900">
                    <strong>Premium Package:</strong> Includes lyrics creation based
                    on your story, idea, dedication, or message.
                  </p>
                )}
              </div>

              {/* FINAL ROYALTY AND PRODUCTION ARRANGEMENT */}
              <div className="mt-9 border-t border-pink-100 pt-8">
                <h3 className="text-center text-2xl font-black">
                  Final Royalty & Production Arrangement
                </h3>

                <p className="mx-auto mt-2 max-w-2xl text-center text-sm leading-6 text-slate-500">
                  Choose your preferred production and music distribution arrangement.
                  Final terms will be agreed upon before release.
                </p>

                <div className="mt-6 grid gap-5 md:grid-cols-2">
                  <div className="rounded-2xl border border-pink-100 p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      Option 1 — Self-Produced
                    </p>
                    <h4 className="mt-2 text-xl font-black">
                      100% Client / 0% Producer
                    </h4>
                    <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
                      <li>• Customer creates and produces their own music.</li>
                      <li>• Uses their own artist name and artist profile.</li>
                      <li>• Customer retains 100% of the agreed royalties.</li>
                      <li>• Customer handles their own music distribution.</li>
                      <li className="font-bold text-emerald-900">
                        • ADCreativePH only provides the final audio file.
                      </li>
                      <li>• No music distribution or royalty management is included.</li>
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      Option 2 — Shared Distribution
                    </p>
                    <h4 className="mt-2 text-xl font-black">
                      80% Client / 20% ADCreativePH
                    </h4>
                    <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
                      <li>• Royalty sharing: 80% client / 20% ADCreativePH.</li>
                      <li>• Music released through a DistroKid account with Splits enabled.</li>
                      <li>• Music uploaded under Lyra Verse or Donum Music, depending on genre and musical style.</li>
                      <li>• If the client does not have an artist profile, an applicable $10 artist profile fee will be charged.</li>
                      <li>• Royalties automatically divided through DistroKid Splits, subject to DistroKid's terms.</li>
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-white p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      Option 3 — ADCreativePH Artist Profile
                    </p>
                    <h4 className="mt-2 text-xl font-black">
                      50% Client / 50% ADCreativePH
                    </h4>
                    <ul className="mt-3 space-y-2 text-sm leading-6 text-slate-600">
                      <li>• Music released under an ADCreativePH-managed artist profile.</li>
                      <li>• Music uploaded under Lyra Verse or Donum Music, depending on genre and musical style.</li>
                      <li>• No DistroKid Splits setup.</li>
                      <li>• Income received through the ADCreativePH account.</li>
                      <li>• Earnings manually calculated and shared 50/50 with the client.</li>
                      <li>• Available only for approved arrangements with reduced or waived production fees.</li>
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-pink-100 p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      Option 4 — Flexible Arrangement
                    </p>
                    <h4 className="mt-2 text-xl font-black">To Be Discussed</h4>
                    <p className="mt-3 text-sm leading-6 text-slate-600">
                      Production, artist profile, distribution, and royalty
                      arrangements will be discussed and agreed upon before release.
                    </p>
                  </div>
                </div>

                <div className="mt-6">
                  <label className="mb-2 block text-sm font-bold text-slate-700">
                    Preferred Royalty & Production Arrangement *
                  </label>
                  <select
                    required
                    value={musicOrder.royalty_option}
                    onChange={(e) => chooseRoyaltyArrangement(e.target.value)}
                    className="w-full rounded-xl border border-pink-200 bg-white px-4 py-3 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
                  >
                    <option value="client_100">
                      100% Client / 0% Producer – Self-Produced
                    </option>
                    <option value="client_80_producer_20">
                      80% Client / 20% ADCreativePH – Shared Distribution
                    </option>
                    <option value="split_50_50">
                      50% Client / 50% ADCreativePH – ADCreativePH Artist Profile
                    </option>
                    <option value="discuss">To Be Discussed</option>
                  </select>
                </div>

                {musicOrder.royalty_option === "client_100" && (
                  <div className="mt-5 rounded-xl border border-pink-200 bg-pink-50 p-4 text-sm leading-6 text-slate-700">
                    <strong>Self-Produced Arrangement:</strong> ADCreativePH will
                    provide the final audio file only. You will use your own artist
                    profile and handle your own music distribution. No distribution
                    assistance or royalty management is included.
                  </div>
                )}

                {(musicOrder.royalty_option === "client_80_producer_20" ||
                  musicOrder.royalty_option === "split_50_50") && (
                  <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-950">
                    <strong>Artist Placement Notice:</strong> Final artist placement
                    (Lyra Verse or Donum Music) is subject to ADCreativePH approval
                    and will depend on the song's genre and musical style.
                  </div>
                )}

                {musicOrder.royalty_option === "client_80_producer_20" && (
                  <div className="mt-4 rounded-xl bg-white p-4 text-sm leading-6 text-slate-600">
                    <strong className="text-emerald-950">DistroKid Splits:</strong>{" "}
                    The 80/20 arrangement uses DistroKid Splits. If you do not have
                    an artist profile, an applicable $10 artist profile fee may apply.
                    This fee is separate from the music production package.
                  </div>
                )}

                {musicOrder.royalty_option === "split_50_50" && (
                  <div className="mt-4 rounded-xl bg-white p-4 text-sm leading-6 text-slate-600">
                    <strong className="text-emerald-950">Manual Income Sharing:</strong>{" "}
                    Music will be released under the ADCreativePH-managed artist
                    profile. Earnings will be received through the ADCreativePH
                    account and manually calculated and shared 50/50 according
                    to the agreed terms.
                  </div>
                )}

                {musicOrder.royalty_option === "discuss" && (
                  <div className="mt-5 rounded-xl bg-pink-50 p-4 text-sm leading-6 text-slate-700">
                    <strong>To Be Discussed:</strong> Production, artist profile,
                    distribution, and royalty terms will be discussed and agreed
                    upon before release.
                  </div>
                )}

                <p className="mt-5 text-xs leading-6 text-slate-500">
                  All royalty arrangements are subject to a written agreement.
                  Income sharing, applicable deductions, reporting, ownership,
                  and distribution permissions must be agreed upon before release.
                </p>
              </div>

              {/* MUSIC ORDER FORM */}
              <div className="mt-10 border-t border-pink-100 pt-9">
                <div className="mx-auto max-w-3xl text-center">
                  <p className="text-xs font-bold uppercase tracking-widest text-emerald-900">
                    Place Your Order
                  </p>
                  <h3 className="mt-2 text-2xl font-black md:text-3xl">
                    AI Music Order Form
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-slate-500">
                    Complete the form below. Your order will be sent to our team
                    for review. We will contact you about the next steps.
                  </p>
                </div>

                <form
                  onSubmit={submitMusicOrder}
                  className="mx-auto mt-7 max-w-3xl space-y-5 rounded-2xl border border-pink-100 bg-pink-50/30 p-5 md:p-7"
                >
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-sm font-bold">Full Name *</label>
                      <input
                        required
                        maxLength={150}
                        value={musicOrder.customer_name}
                        onChange={(e) => updateMusicOrder("customer_name", e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-xl border border-pink-200 bg-white px-4 py-3 outline-none focus:border-emerald-700"
                      />
                    </div>

                    <div>
                      <label className="mb-2 block text-sm font-bold">Email Address *</label>
                      <input
                        required
                        type="email"
                        maxLength={254}
                        value={musicOrder.customer_email}
                        onChange={(e) => updateMusicOrder("customer_email", e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-pink-200 bg-white px-4 py-3 outline-none focus:border-emerald-700"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-bold">Contact Number</label>
                    <input
                      maxLength={40}
                      value={musicOrder.customer_phone}
                      onChange={(e) => updateMusicOrder("customer_phone", e.target.value)}
                      placeholder="Your phone or mobile number"
                      className="w-full rounded-xl border border-pink-200 bg-white px-4 py-3 outline-none focus:border-emerald-700"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-bold">Selected Package</label>
                    <input
                      readOnly
                      value={musicOrder.package_name}
                      className="w-full rounded-xl border border-pink-200 bg-slate-100 px-4 py-3 font-bold text-emerald-950"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-bold">Song Title (Optional)</label>
                    <input
                      maxLength={200}
                      value={musicOrder.song_title}
                      onChange={(e) => updateMusicOrder("song_title", e.target.value)}
                      placeholder="Your preferred song title"
                      className="w-full rounded-xl border border-pink-200 bg-white px-4 py-3 outline-none focus:border-emerald-700"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-bold">
                      Song Concept / Story / Idea *
                    </label>
                    <textarea
                      required
                      rows={5}
                      maxLength={5000}
                      value={musicOrder.song_concept}
                      onChange={(e) => updateMusicOrder("song_concept", e.target.value)}
                      placeholder="Tell us about the song you want. Include the story, message, mood, genre, language, or dedication..."
                      className="w-full rounded-xl border border-pink-200 bg-white px-4 py-3 outline-none focus:border-emerald-700"
                    />
                    <p className="mt-1 text-right text-xs text-slate-400">
                      {musicOrder.song_concept.length}/5000 characters
                    </p>
                  </div>

                  {/* RELEASE ASSISTANCE */}
                  <div className="rounded-xl border border-emerald-200 bg-white p-5">
                    <p className="text-sm font-bold text-emerald-950">
                      Music Release Assistance
                    </p>

                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      Optional service to help prepare your song for music platform release.
                    </p>

                    <label className="mt-3 flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={musicOrder.release_assistance}
                        disabled={requiresReleaseAssistance}
                        onChange={(e) =>
                          updateMusicOrder(
                            "release_assistance",
                            e.target.checked
                          )
                        }
                        className="mt-1 h-4 w-4 accent-emerald-800 disabled:cursor-not-allowed"
                      />

                      <span className="text-sm leading-6 text-slate-700">
                        Yes, I want ADCreativePH to assist with preparing my song
                        for music platform release.

                        {requiresReleaseAssistance && (
                          <span className="mt-1 block font-bold text-emerald-900">
                            Automatically included because you selected a shared royalty arrangement.
                          </span>
                        )}
                      </span>
                    </label>

                    <p className="mt-3 text-sm font-bold text-emerald-900">
                      {isPremiumPackage
                        ? musicOrder.release_assistance
                          ? "Included — ₱0 additional"
                          : "Optional — Included at no additional cost"
                        : musicOrder.release_assistance
                          ? "+₱299 release assistance"
                          : "No additional release assistance"}
                    </p>
                  </div>

                  {/* ORDER TOTAL */}
                  <div className="rounded-2xl bg-emerald-950 p-5 text-white">
                    <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">
                      Estimated Order Total
                    </p>
                    <p className="mt-2 text-3xl font-black">
                      ₱{musicTotalPrice.toLocaleString("en-PH")}
                    </p>

                    <div className="mt-3 space-y-1 text-sm text-emerald-100">
                      <div className="flex justify-between gap-3">
                        <span>{musicOrder.package_name}</span>
                        <span>₱{musicBasePrice.toLocaleString("en-PH")}</span>
                      </div>

                      <div className="flex justify-between gap-3">
                        <span>Release Assistance</span>
                        <span>
                          {isPremiumPackage
                            ? musicOrder.release_assistance
                              ? "Included"
                              : "Not selected"
                            : musicReleaseFee > 0
                              ? `₱${musicReleaseFee.toLocaleString("en-PH")}`
                              : "Not selected"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {musicOrderMessage && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900">
                      <p className="font-bold">{musicOrderMessage}</p>
                      {musicOrderReference && (
                        <p className="mt-2 break-all">
                          Order Reference: <strong>{musicOrderReference}</strong>
                        </p>
                      )}
                      {musicOrderTotal !== null && (
                        <p className="mt-1 font-bold">
                          Order Total: ₱{musicOrderTotal.toLocaleString("en-PH")}
                        </p>
                      )}
                      <p className="mt-2 text-xs">
                        Please wait for our team to contact you regarding your order.
                      </p>
                    </div>
                  )}

                  {musicOrderError && (
                    <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                      {musicOrderError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={musicOrderLoading}
                    className="w-full rounded-xl bg-emerald-950 py-4 font-bold text-white shadow-md transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {musicOrderLoading ? "Submitting Your Order..." : "Submit AI Music Order →"}
                  </button>

                  <p className="text-center text-xs leading-5 text-slate-400">
                    Submitting this form will create your order and redirect
                    you to the payment page.
                  </p>
                </form>
              </div>

              {/* CONTACT CTA */}
              <div className="mt-8 rounded-2xl bg-slate-900 p-5 text-center text-white">
                <h4 className="font-black">Ready to Create Your Own Song?</h4>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Contact ADCreativePH through our social channels to discuss
                  your song idea, selected package, lyrics, and release arrangement.
                </p>
                <a href="#about" className="mt-4 inline-block rounded-xl bg-white px-6 py-3 text-sm font-bold text-emerald-950 transition hover:bg-emerald-50">
                  Contact Us →
                </a>
              </div>
            </div>
          )}

          <p className="mx-auto mt-6 max-w-3xl text-center text-xs leading-6 text-slate-400">
            AI-assisted music production is subject to the applicable AI platform's
            commercial-use terms. Music distribution is subject to distributor
            approval and platform requirements. Copyright and ownership arrangements
            must be agreed in writing.
          </p>
        </div>
      </section>

      {/* MUSIC RELEASE ONLY */}
      <section
        id="music-release"
        className="mx-auto max-w-7xl px-6 py-16"
      >
        <div className="rounded-3xl border border-pink-100 bg-white p-6 shadow-lg md:p-10">
          <div className="text-center">
            <p className="text-sm font-bold uppercase tracking-widest text-emerald-800">
              ADCreativePH Music Services
            </p>
            <h2 className="mt-3 text-3xl font-black md:text-4xl">
              Music Release Only
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-slate-500">
              Let your music reach streaming platforms. We prepare your
              cover artwork, metadata, and distribution submission.
              You provide the finished songs.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {musicReleaseOnlyPackages.map((pkg) => (
              <button
                key={pkg.name}
                type="button"
                onClick={() => chooseMusicReleasePackage(pkg.name)}
                className={`rounded-2xl border p-5 text-left transition ${
                  musicReleaseForm.package_name === pkg.name
                    ? "border-emerald-700 bg-emerald-50 ring-2 ring-emerald-700"
                    : "border-pink-100 bg-white hover:border-emerald-500"
                }`}
              >
                <p className="font-bold text-slate-800">{pkg.name}</p>
                <p className="mt-2 text-2xl font-black text-emerald-800">
                  ₱{pkg.price.toLocaleString("en-PH")}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {pkg.song_count} {pkg.song_count === 1 ? "song" : "songs"}
                </p>
              </button>
            ))}
          </div>

          <form onSubmit={submitMusicReleaseOrder} className="mt-10 space-y-8">
            <div>
              <h3 className="text-xl font-black">Customer Information</h3>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <input
                  required
                  value={musicReleaseForm.customer_name}
                  onChange={(e) =>
                    setMusicReleaseForm((p) => ({
                      ...p,
                      customer_name: e.target.value,
                    }))
                  }
                  placeholder="Full name"
                  className="rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-700"
                />
                <input
  type="email"
  required
  value={musicReleaseForm.release_email}
  onChange={(e) =>
    setMusicReleaseForm((previous) => ({
      ...previous,
      release_email: e.target.value,
    }))
  }
  className="rounded-xl border border-pink-200 px-4 py-3"
  placeholder="Email for DistroKid invitation and release updates"
/>
                <input
                  value={musicReleaseForm.customer_phone}
                  onChange={(e) =>
                    setMusicReleaseForm((p) => ({
                      ...p,
                      customer_phone: e.target.value,
                    }))
                  }
                  placeholder="Contact number"
                  className="rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div>
              <h3 className="text-xl font-black">Royalty Sharing</h3>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label className="flex cursor-pointer gap-3 rounded-xl border border-pink-200 p-4">
                  <input
                    type="radio"
                    name="music-release-royalty"
                    checked={
                      musicReleaseForm.royalty_option ===
                      "client_80_adcreative_20"
                    }
                    onChange={() =>
                      setMusicReleaseForm((p) => ({
                        ...p,
                        royalty_option: "client_80_adcreative_20",
                      }))
                    }
                  />
                  <span>
                    <strong>80% Client / 20% ADCreativePH</strong>
                    <span className="block text-sm text-slate-500">
                      Royalty-sharing arrangement
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer gap-3 rounded-xl border border-pink-200 p-4">
                  <input
                    type="radio"
                    name="music-release-royalty"
                    checked={
                      musicReleaseForm.royalty_option === "split_50_50"
                    }
                    onChange={() =>
                      setMusicReleaseForm((p) => ({
                        ...p,
                        royalty_option: "split_50_50",
                      }))
                    }
                  />
                  <span>
                    <strong>50% Client / 50% ADCreativePH</strong>
                    <span className="block text-sm text-slate-500">
                      Equal royalty-sharing arrangement
                    </span>
                  </span>
                </label>
              </div>
            </div>

            <div>
              <h3 className="text-xl font-black">
                Song Information ({musicReleaseForm.tracks.length} tracks)
              </h3>

              <div className="mt-4 space-y-6">
                {musicReleaseForm.tracks.map((track, index) => (
                  <div
                    key={index}
                    className="rounded-2xl border border-pink-100 bg-pink-50/30 p-5"
                  >
                    
<h4 className="mb-4 font-bold text-emerald-900">
  Track {index + 1}
</h4>

{index > 0 && (
  <label className="mb-4 flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
    <input
      type="checkbox"
      className="h-4 w-4 accent-emerald-600"
      onChange={(e) => {
        if (!e.target.checked) return;

        setMusicReleaseForm((previous) => {
          const source = previous.tracks[index - 1];

          return {
            ...previous,
            tracks: previous.tracks.map((item, trackIndex) =>
              trackIndex === index
                ? {
                    ...item,
                    songwriter_names: source.songwriter_names,
                    composer_names: source.composer_names,
                    lyricist_names: source.lyricist_names,
                    producer_credits: source.producer_credits,
                    featured_artist: source.featured_artist,
                    other_credits: source.other_credits,
                  }
                : item
            ),
          };
        });
      }}
    />
    Use credits from Track {index}
  </label>
)}


                    <div className="grid gap-4 md:grid-cols-2">
                      <input
                        required
                        value={track.song_title ?? ""}
                        onChange={(e) =>
                          updateMusicReleaseTrack(index, "song_title", e.target.value)
                        }
                        placeholder="Song title *"
                        className="rounded-xl border border-pink-200 bg-white px-4 py-3"
                      />
                      <input
                        value={track.version ?? ""}
                        onChange={(e) =>
                          updateMusicReleaseTrack(index, "version", e.target.value)
                        }
                        placeholder="Version (optional)"
                        className="rounded-xl border border-pink-200 bg-white px-4 py-3"
                      />
                      <input
                        required
                        value={track.genre ?? ""}
                        onChange={(e) =>
                          updateMusicReleaseTrack(index, "genre", e.target.value)
                        }
                        placeholder="Genre *"
                        className="rounded-xl border border-pink-200 bg-white px-4 py-3"
                      />
                      <input
                        required
                        value={track.language ?? ""}
                        onChange={(e) =>
                          updateMusicReleaseTrack(index, "language", e.target.value)
                        }
                        placeholder="Language *"
                        className="rounded-xl border border-pink-200 bg-white px-4 py-3"
                      />
                      <input
                        required
                        value={track.songwriter_names ?? ""}
                        onChange={(e) =>
                          updateMusicReleaseTrack(index, "songwriter_names", e.target.value)
                        }
                        placeholder="Songwriter name(s) *"
                        className="rounded-xl border border-pink-200 bg-white px-4 py-3"
                      />
                      <input
                        value={track.composer_names ?? ""}
                        onChange={(e) =>
                          updateMusicReleaseTrack(index, "composer_names", e.target.value)
                        }
                        placeholder="Composer name(s)"
                        className="rounded-xl border border-pink-200 bg-white px-4 py-3"
                      />
                      <input
                        value={track.lyricist_names ?? ""}
                        onChange={(e) =>
                          updateMusicReleaseTrack(index, "lyricist_names", e.target.value)
                        }
                        placeholder="Lyricist name(s)"
                        className="rounded-xl border border-pink-200 bg-white px-4 py-3"
                      />
                      <input
                        value={track.producer_credits ?? ""}
                        onChange={(e) =>
                          updateMusicReleaseTrack(index, "producer_credits", e.target.value)
                        }
                        placeholder="Producer credits"
                        className="rounded-xl border border-pink-200 bg-white px-4 py-3"
                      />
                      <input
                        value={track.featured_artist ?? ""}
                        onChange={(e) =>
                          updateMusicReleaseTrack(index, "featured_artist", e.target.value)
                        }
                        placeholder="Featured artist (optional)"
                        className="rounded-xl border border-pink-200 bg-white px-4 py-3"
                      />
                      <input
                        value={track.other_credits ?? ""}
                        onChange={(e) =>
                          updateMusicReleaseTrack(index, "other_credits", e.target.value)
                        }
                        placeholder="Other credits"
                        className="rounded-xl border border-pink-200 bg-white px-4 py-3"
                      />
                      <label className="text-sm text-slate-600">
                        Target release date
                        <input
                          type="date"
                          value={track.target_release_date ?? ""}
                          onChange={(e) =>
                            updateMusicReleaseTrack(index, "target_release_date", e.target.value)
                          }
                          className="mt-1 w-full rounded-xl border border-pink-200 bg-white px-4 py-3"
                        />
                      </label>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={track.is_explicit ?? false}
                          onChange={(e) =>
                            updateMusicReleaseTrack(index, "is_explicit", e.target.checked)
                          }
                        />
                        Contains explicit content
                      </label>
                    </div>

                    <textarea
                      value={track.previous_release_info ?? ""}
                      onChange={(e) =>
                        updateMusicReleaseTrack(index, "previous_release_info", e.target.value)
                      }
                      placeholder="Previous release information (if any)"
                      className="mt-4 w-full rounded-xl border border-pink-200 bg-white px-4 py-3"
                      rows={2}
                    />

                    <textarea
                      value={track.lyrics ?? ""}
                      onChange={(e) =>
                        updateMusicReleaseTrack(index, "lyrics", e.target.value)
                      }
                      placeholder="Lyrics (optional)"
                      className="mt-4 w-full rounded-xl border border-pink-200 bg-white px-4 py-3"
                      rows={3}
                    />
                  </div>
                ))}
              </div>
            </div>

            {musicReleaseForm.tracks.length === 1 ? (
              <div>
                <h3 className="text-xl font-black">Upload Finished Audio</h3>
                <p className="mt-2 text-sm text-slate-500">
                  MP3, WAV, M4A, AAC, or FLAC. Maximum 50MB.
                </p>
                <input
  key="single-audio-upload"
  type="file"
                  accept=".mp3,.wav,.m4a,.aac,.flac,audio/*"
                  onChange={(e) =>
                    setMusicReleaseAudioFile(e.target.files?.[0] || null)
                  }
                  className="mt-4 block w-full rounded-xl border border-pink-200 p-3"
                />
                {musicReleaseAudioFile && (
                  <p className="mt-2 text-sm text-emerald-800">
                    Selected: {musicReleaseAudioFile.name}
                  </p>
                )}
              </div>
            ) : (
              <div>
                <h3 className="text-xl font-black">Google Drive Folder Link</h3>
                <p className="mt-2 text-sm text-slate-500">
                  Upload all finished songs to one Google Drive folder.
                  Set sharing to Anyone with the link – Viewer.
                </p>
                <input
  key="bulk-google-drive-url"
  type="url"
                  required
                  value={musicReleaseForm.google_drive_url}
                  onChange={(e) =>
                    setMusicReleaseForm((p) => ({
                      ...p,
                      google_drive_url: e.target.value,
                    }))
                  }
                  placeholder="https://drive.google.com/drive/folders/..."
                  className="mt-4 w-full rounded-xl border border-pink-200 px-4 py-3"
                />
              </div>
            )}

            <div>
              <h3 className="text-xl font-black">Cover Artwork Brief</h3>
              <textarea
                value={musicReleaseForm.artwork_brief}
                onChange={(e) =>
                  setMusicReleaseForm((p) => ({
                    ...p,
                    artwork_brief: e.target.value,
                  }))
                }
                placeholder="Describe your desired cover artwork..."
                className="mt-4 w-full rounded-xl border border-pink-200 px-4 py-3"
                rows={3}
              />
              <textarea
                value={musicReleaseForm.artwork_reference_urls}
                onChange={(e) =>
                  setMusicReleaseForm((p) => ({
                    ...p,
                    artwork_reference_urls: e.target.value,
                  }))
                }
                placeholder="Reference image URLs (optional, one per line)"
                className="mt-4 w-full rounded-xl border border-pink-200 px-4 py-3"
                rows={2}
              />
            </div>

            <label className="flex items-start gap-3 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={musicReleaseForm.terms_accepted}
                onChange={(e) =>
                  setMusicReleaseForm((p) => ({
                    ...p,
                    terms_accepted: e.target.checked,
                  }))
                }
                className="mt-1"
              />
              <span>
                I confirm that I own or have permission to distribute all
                submitted music and materials. I agree to the royalty-sharing
                arrangement and understand that copyright ownership is not
                transferred by this agreement. Distribution approval and
                release dates are subject to platform review.
              </span>
            </label>

            {musicReleaseError && (
              <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
                {musicReleaseError}
              </p>
            )}

            {musicReleaseMessage && (
              <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
                {musicReleaseMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={musicReleaseLoading || !currentUser?.email}
              className="w-full rounded-xl bg-emerald-800 px-6 py-4 font-bold text-white transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {musicReleaseLoading
                ? "Processing Order..."
                : "Continue to Payment"}
            </button>

            {!currentUser?.email && (
              <p className="text-center text-sm text-slate-500">
                Please log in using your verified customer account to order.
              </p>
            )}
          </form>
        </div>
      </section>


      {/* DIGITAL PRODUCTS */}
      <section id="apps" className="mx-auto max-w-7xl px-6 py-12 md:py-16">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-emerald-900">Our Collection</p>
            <h2 className="mt-3 text-3xl font-black md:text-4xl">Explore Digital Products</h2>
            <p className="mt-3 text-slate-500">Find the right digital tools and resources for you.</p>
          </div>

          <input
            type="search"
            placeholder="Search products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-pink-200 bg-white px-5 py-4 text-slate-800 shadow-sm outline-none placeholder:text-slate-400 focus:border-emerald-800 focus:ring-2 focus:ring-emerald-100 md:max-w-sm"
          />
        </div>

        <div className="mt-9 flex flex-wrap gap-3">
          {categories.map((item) => (
            <button
              key={item}
              onClick={() => setCategory(item)}
              className={`rounded-full px-5 py-2.5 text-sm font-bold transition ${
                category === item
                  ? "bg-emerald-950 text-white shadow-md"
                  : "border border-pink-200 bg-white text-slate-600 hover:border-emerald-800 hover:text-emerald-950"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {loading && <p className="mt-12 text-center text-slate-500">Loading products...</p>}
        {error && <p className="mt-12 text-center text-red-600">Unable to load products: {error}</p>}

        {!loading && !error && (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filteredApps.map((app) => {
              const galleryImages =
                app.image_urls && app.image_urls.length > 0
                  ? app.image_urls.slice(0, 3)
                  : app.image_url
                    ? [app.image_url]
                    : [];

              const activeImageIndex = Math.min(
                selectedGalleryImages[app.id] ?? 0,
                Math.max(galleryImages.length - 1, 0)
              );

              const isExpanded = expandedAppId === app.id;

              return (
                <article
                  key={app.id}
                  className="overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-sm transition hover:border-emerald-300 hover:shadow-xl"
                >
                  {/* PRODUCT COVER */}
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedAppId(isExpanded ? null : app.id)
                    }
                    className="group relative flex h-56 w-full items-center justify-center overflow-hidden bg-gradient-to-br from-pink-200 via-rose-100 to-emerald-200"
                    aria-expanded={isExpanded}
                    aria-label={`${isExpanded ? "Hide" : "View"} details for ${app.name}`}
                  >
                    {galleryImages.length > 0 ? (
                      <img
                        src={galleryImages[0]}
                        alt={app.name}
                        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <span className="text-7xl">{app.icon || "📦"}</span>
                    )}

                    {app.tag && (
                      <span className="absolute right-4 top-4 rounded-full bg-emerald-950 px-3 py-1 text-xs font-bold text-white">
                        {app.tag}
                      </span>
                    )}

                    <span className="absolute bottom-3 right-3 rounded-full bg-white/95 px-4 py-2 text-xs font-bold text-emerald-950 shadow">
                      {isExpanded ? "Close Details ↑" : "View Details ↓"}
                    </span>
                  </button>

                  <div className="p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                      {app.category || "General"}
                    </p>

                    <h3 className="mt-2 text-xl font-black">{app.name}</h3>



                    {/* PRICES */}
                    <div className="mt-5 border-t border-pink-100 pt-4">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Lifetime</span>
                        <strong>₱{Number(app.lifetime ?? 0).toLocaleString("en-PH")}</strong>
                      </div>

                      <div className="mt-2 flex justify-between text-sm">
                        <span className="text-slate-500">Monthly</span>
                        <strong>₱{Number(app.monthly ?? 0).toLocaleString("en-PH")}/mo</strong>
                      </div>
                    </div>

                    {/* EXPANDED PRODUCT DETAILS */}
                    {isExpanded && (
                      <div className="mt-5 border-t border-pink-100 pt-5">
                        <h4 className="font-black text-emerald-950">
                          Product Details
                        </h4>

                        {app.description && (
                          <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-600">
                            {app.description}
                          </p>
                        )}

                        {galleryImages.length > 0 && (
                          <div className="mt-5">
                            <p className="mb-3 text-sm font-bold text-emerald-950">
                              Product Gallery ({galleryImages.length}/3)
                            </p>

                            <div className="overflow-hidden rounded-xl border border-pink-100 bg-pink-50">
                              <img
                                src={galleryImages[activeImageIndex]}
                                alt={`${app.name} photo ${activeImageIndex + 1}`}
                                className="h-64 w-full object-contain"
                              />
                            </div>

                            {galleryImages.length > 1 && (
                              <div className="mt-3 grid grid-cols-3 gap-2">
                                {galleryImages.map((image, index) => (
                                  <button
                                    key={`${app.id}-gallery-${index}`}
                                    type="button"
                                    onClick={() =>
                                      setSelectedGalleryImages((previous) => ({
                                        ...previous,
                                        [app.id]: index,
                                      }))
                                    }
                                    className={`overflow-hidden rounded-lg border-2 transition ${
                                      activeImageIndex === index
                                        ? "border-emerald-700 ring-2 ring-emerald-100"
                                        : "border-pink-100 hover:border-emerald-300"
                                    }`}
                                    aria-label={`View photo ${index + 1}`}
                                  >
                                    <img
                                      src={image}
                                      alt={`${app.name} thumbnail ${index + 1}`}
                                      className="h-20 w-full object-cover"
                                    />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {app.category && (
                          <p className="mt-5 text-sm text-slate-600">
                            <strong className="text-emerald-950">Category:</strong>{" "}
                            {app.category}
                          </p>
                        )}

                        {app.tag && (
                          <p className="mt-2 text-sm text-slate-600">
                            <strong className="text-emerald-950">Tag:</strong>{" "}
                            {app.tag}
                          </p>
                        )}
                      </div>
                    )}

                    {/* ACTIONS */}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedAppId(isExpanded ? null : app.id)
                      }
                      className="mt-5 w-full rounded-xl border border-emerald-800 py-3 font-bold text-emerald-950 transition hover:bg-emerald-50"
                    >
                      {isExpanded ? "Hide Product Details ↑" : "View Product Details ↓"}
                    </button>


<button
  type="button"
  onClick={() => {
    fetch("/api/track-click", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "digital_product",
        id: app.id,
      }),
      keepalive: true,
    }).catch((error) => {
      console.error("Digital product click tracking failed:", error);
    });

    window.location.href = `/checkout?id=${encodeURIComponent(app.id)}`;
  }}
  className="mt-3 w-full rounded-xl bg-emerald-950 py-3 font-bold text-white transition hover:bg-emerald-900"
>
  Buy Now →
</button>

                  </div>
                </article>
              );
            })}
          </div>
        )}

        {!loading && !error && filteredApps.length === 0 && (
          <p className="mt-12 text-center text-slate-500">
            No products found. Try another search.
          </p>
        )}
      </section>


      {/* AFFILIATE PRODUCTS */}
      <section id="affiliates" className="border-y border-pink-100 bg-white px-6 py-20">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm font-bold uppercase tracking-widest text-emerald-900">Recommended Finds</p>
          <h2 className="mt-3 text-3xl font-black md:text-4xl">Affiliate Products</h2>
          <p className="mt-3 text-slate-500">Discover products and recommendations from our affiliate partners.</p>

          {affiliates.length === 0 ? (
            <p className="mt-8 text-slate-400">No affiliate products available yet.</p>
          ) : (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {affiliates.map((item) => (
                <article key={item.id} className="overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                  <div className="relative flex h-48 items-center justify-center bg-gradient-to-br from-pink-100 to-emerald-100">
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.name} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-6xl">🛍️</span>
                    )}
                    {item.tag && (
                      <span className="absolute right-3 top-3 rounded-full bg-emerald-950 px-3 py-1 text-xs font-bold text-white">
                        {item.tag}
                      </span>
                    )}
                  </div>
                  <div className="p-5">
                    <p className="text-xs font-bold uppercase text-emerald-900">{item.category || "Recommended"}</p>
                    <h3 className="mt-2 text-lg font-black">{item.name}</h3>
                    <p className="mt-2 min-h-12 text-sm text-slate-500">
                      {item.description || "Check out this recommended product."}
                    </p>
                    <p className="mt-4 text-xl font-black text-emerald-950">
                      ₱{Number(item.price ?? 0).toLocaleString("en-PH")}
                    </p>

<a
  href={item.affiliate_url}
  target="_blank"
  rel="noopener noreferrer"
  onClick={() => {
    fetch("/api/track-click", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "affiliate",
        id: item.id,
      }),
      keepalive: true,
    }).catch((error) => {
      console.error("Affiliate click tracking failed:", error);
    });
  }}
  className="mt-4 block rounded-xl bg-emerald-950 py-3 text-center font-bold text-white hover:bg-emerald-900"
>
  View Product →
</a>

                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* INSURANCE SERVICES */}
      <section id="insurance" className="mx-auto max-w-7xl px-6 py-20">
        <p className="text-sm font-bold uppercase tracking-widest text-emerald-900">Insurance Services</p>
        <h2 className="mt-3 text-3xl font-black md:text-4xl">Meet Our Insurance Advisors</h2>
        <p className="mt-3 text-slate-500">Get in touch with an advisor to learn more about available insurance plans.</p>

        {advisors.length === 0 ? (
          <p className="mt-8 text-slate-400">Insurance advisors will be listed here soon.</p>
        ) : (
          <div className="mt-10 space-y-10">
            {advisors.map((advisor) => {
              const advisorProducts = insuranceProducts.filter(
                (product) => product.advisor_id === advisor.id
              );

              return (
                <div key={advisor.id} className="overflow-hidden rounded-3xl border border-pink-100 bg-white p-6 shadow-sm md:p-8">
                  <div className="flex flex-col gap-6 md:flex-row">
                    <div className="h-36 w-36 shrink-0 overflow-hidden rounded-2xl bg-gradient-to-br from-pink-100 to-emerald-100">
                      {advisor.photo_url ? (
                        <img src={advisor.photo_url} alt={advisor.advisor_name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-5xl">👤</div>
                      )}
                    </div>

                    <div className="flex-1">
                      <h3 className="text-2xl font-black">{advisor.advisor_name}</h3>
                      {advisor.position && <p className="mt-1 font-semibold text-emerald-900">{advisor.position}</p>}
                      {advisor.company_name && <p className="mt-1 text-sm text-slate-500">{advisor.company_name}</p>}
                      {advisor.bio && <p className="mt-3 text-sm leading-6 text-slate-600">{advisor.bio}</p>}

                      <div className="mt-4 flex flex-wrap gap-3">
                        {advisor.messenger_url && (

<a
  href={advisor.messenger_url}
  target="_blank"
  rel="noopener noreferrer"
  onClick={() => {
    fetch("/api/track-click", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "insurance_advisor",
        id: advisor.id,
      }),
      keepalive: true,
    }).catch((error) => {
      console.error("Insurance advisor click tracking failed:", error);
    });
  }}
  className="rounded-xl bg-emerald-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-900"
>
  Message Advisor
</a>
)}
                        {advisor.phone && (
                          <a href={`tel:${advisor.phone}`} className="rounded-xl border border-emerald-800 px-5 py-2.5 text-sm font-bold text-emerald-950 hover:bg-emerald-50">
                            Call Advisor
                          </a>
                        )}
                        {advisor.facebook_url && (
                          <a href={advisor.facebook_url} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-pink-200 px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-pink-50">
                            Facebook
                          </a>
                        )}
                      </div>
                    </div>
                  </div>

                  {advisorProducts.length > 0 && (
                    <div className="mt-8 border-t border-pink-100 pt-6">
                      <h4 className="text-lg font-black text-emerald-950">Available Insurance Plans</h4>
                      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {advisorProducts.map((product) => {
                          const contactUrl =
                            product.inquiry_url ||
                            advisor.messenger_url ||
                            advisor.facebook_url;

                          return (
                            <div key={product.id} className="overflow-hidden rounded-2xl border border-pink-100 bg-pink-50/40">
                              {product.image_url && (
                                <img src={product.image_url} alt={product.name} className="h-40 w-full object-cover" />
                              )}
                              <div className="p-5">
                                {product.category && (
                                  <p className="text-xs font-bold uppercase text-emerald-900">{product.category}</p>
                                )}
                                <h5 className="mt-2 text-lg font-black">{product.name}</h5>
                                <p className="mt-2 text-sm leading-6 text-slate-500">
                                  {product.description || "Contact the advisor for more information."}
                                </p>
                                {contactUrl && (

<a
  href={contactUrl}
  target="_blank"
  rel="noopener noreferrer"
  onClick={() => {
    fetch("/api/track-click", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        type: "insurance_product",
        id: product.id,
      }),
      keepalive: true,
    }).catch((error) => {
      console.error("Insurance product click tracking failed:", error);
    });
  }}
  className="mt-4 block rounded-xl bg-emerald-950 py-3 text-center text-sm font-bold text-white hover:bg-emerald-900"
>
  Inquire About This Plan →
</a>

                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* PROMOTED BUSINESSES */}
      <section id="promotions" className="border-y border-pink-100 bg-gradient-to-r from-pink-50 via-white to-emerald-50 px-6 py-20">
        <div className="mx-auto max-w-7xl">
          <p className="text-sm font-bold uppercase tracking-widest text-emerald-900">Featured Partners</p>
          <h2 className="mt-3 text-3xl font-black md:text-4xl">Promoted Businesses</h2>
          <p className="mt-3 text-slate-500">Discover businesses and services featured on ADCreativePH.</p>

          {promotions.length === 0 ? (
            <p className="mt-8 text-slate-400">No featured businesses yet.</p>
          ) : (
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {promotions.map((item) => (
                <article key={item.id} className="overflow-hidden rounded-2xl border border-pink-100 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
                  <div className="flex h-48 items-center justify-center bg-gradient-to-br from-pink-100 to-emerald-100">
                    {item.image_url ? (
                      <img src={item.image_url} alt={item.business_name} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-6xl">🏪</span>
                    )}
                  </div>
                  <div className="p-6">
                    {item.package_name && (
                      <p className="text-xs font-bold uppercase text-emerald-900">{item.package_name}</p>
                    )}
                    <h3 className="mt-2 text-xl font-black">{item.title}</h3>
                    <p className="mt-1 text-sm font-semibold text-slate-500">{item.business_name}</p>
                    <p className="mt-3 text-sm leading-6 text-slate-500">{item.description}</p>

{item.destination_url && (
  <a
    href={item.destination_url}
    target="_blank"
    rel="noopener noreferrer"
    onClick={() => {
      fetch("/api/track-click", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "business_promotion",
          id: item.id,
        }),
        keepalive: true,
      }).catch((error) => {
        console.error("Business promotion click tracking failed:", error);
      });
    }}
    className="mt-5 block rounded-xl bg-emerald-950 py-3 text-center font-bold text-white hover:bg-emerald-900"
  >
    Visit Business →
  </a>
)}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* PROMOTION APPLICATION FORM */}
      <section className="mx-auto max-w-4xl px-6 py-20">
        <div className="text-center">
          <p className="text-sm font-bold uppercase tracking-widest text-emerald-900">Advertise With Us</p>
          <h2 className="mt-3 text-3xl font-black md:text-4xl">Promote Your Business</h2>
          <p className="mx-auto mt-4 max-w-2xl text-slate-500">
            Want your business to be featured on ADCreativePH?
            Send us your details and our team will review your application.
          </p>
        </div>

        <form onSubmit={submitPromotionRequest} className="mt-10 space-y-5 rounded-3xl border border-pink-100 bg-white p-6 shadow-lg md:p-10">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-bold">Business Name *</label>
              <input required value={promotionForm.business_name} onChange={(e) => setPromotionForm({ ...promotionForm, business_name: e.target.value })} className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-800" placeholder="Your business name" />
            </div>
            <div>
              <label className="mb-2 block text-sm font-bold">Contact Person *</label>
              <input required value={promotionForm.contact_name} onChange={(e) => setPromotionForm({ ...promotionForm, contact_name: e.target.value })} className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-800" placeholder="Your name" />
            </div>
            <div>
              <label className="mb-2 block text-sm font-bold">Email Address</label>
              <input type="email" value={promotionForm.email} onChange={(e) => setPromotionForm({ ...promotionForm, email: e.target.value })} className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-800" placeholder="Email address" />
            </div>
            <div>
              <label className="mb-2 block text-sm font-bold">Phone Number</label>
              <input value={promotionForm.phone} onChange={(e) => setPromotionForm({ ...promotionForm, phone: e.target.value })} className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-800" placeholder="Contact number" />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-bold">Promotion Package</label>
            <select value={promotionForm.package_name} onChange={(e) => setPromotionForm({ ...promotionForm, package_name: e.target.value })} className="w-full rounded-xl border border-pink-200 bg-white px-4 py-3 outline-none focus:border-emerald-800">
              <option>Business Promotion</option>
              <option>Sponsored Product</option>
              <option>Featured Listing</option>
              <option>Banner Advertisement</option>
            </select>
          </div>

          <div>
            <label className="mb-2 block text-sm font-bold">Business Description</label>
            <textarea rows={4} value={promotionForm.description} onChange={(e) => setPromotionForm({ ...promotionForm, description: e.target.value })} className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-800" placeholder="Tell us about your business..." />
          </div>

          <div>
            <label className="mb-2 block text-sm font-bold">Business Image URL (Optional)</label>
            <input type="url" value={promotionForm.image_url} onChange={(e) => setPromotionForm({ ...promotionForm, image_url: e.target.value })} className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-800" placeholder="https://example.com/image.jpg" />
            <p className="mt-1 text-xs text-slate-400">
              Maglagay ng direct image link. Hindi pa supported ang direct image upload sa public form.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-bold">Website URL</label>
              <input type="url" value={promotionForm.website_url} onChange={(e) => setPromotionForm({ ...promotionForm, website_url: e.target.value })} className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-800" placeholder="https://yourwebsite.com" />
            </div>
            <div>
              <label className="mb-2 block text-sm font-bold">Social Media URL</label>
              <input type="url" value={promotionForm.social_media_url} onChange={(e) => setPromotionForm({ ...promotionForm, social_media_url: e.target.value })} className="w-full rounded-xl border border-pink-200 px-4 py-3 outline-none focus:border-emerald-800" placeholder="Facebook or other social link" />
            </div>
          </div>

          {formMessage && (
            <p className="rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">{formMessage}</p>
          )}
          {formError && (
            <p className="rounded-xl bg-red-50 p-4 text-sm text-red-700">{formError}</p>
          )}

          <button type="submit" disabled={formLoading} className="w-full rounded-xl bg-emerald-950 py-4 font-bold text-white shadow-md transition hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60">
            {formLoading ? "Submitting..." : "Submit Promotion Request →"}
          </button>
          <p className="text-center text-xs text-slate-400">
            Your request will be reviewed by our admin before it appears on the website.
          </p>
        </form>
      </section>

      {/* PRICING */}
      <section id="pricing" className="border-y border-pink-100 bg-gradient-to-r from-pink-100 via-white to-emerald-100 px-6 py-20">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-sm font-bold uppercase tracking-widest text-emerald-900">Flexible Access</p>
          <h2 className="mt-3 text-3xl font-black text-slate-800">Choose How You Want to Pay</h2>

          <div className="mt-10 grid gap-6 text-left sm:grid-cols-2">
            <div className="rounded-2xl border border-pink-200 bg-white p-7 shadow-sm">
              <h3 className="text-xl font-black">Lifetime Access</h3>
              <p className="mt-3 text-slate-500">Pay once and enjoy permanent access to your purchased product.</p>
              <p className="mt-6 text-2xl font-black text-emerald-950">One-time payment</p>
            </div>
            <div className="rounded-2xl border border-emerald-300 bg-white p-7 shadow-md">
              <h3 className="text-xl font-black">Monthly Subscription</h3>
              <p className="mt-3 text-slate-500">Get access with a flexible monthly payment.</p>
              <p className="mt-6 text-2xl font-black text-emerald-950">Pay monthly</p>
            </div>
          </div>
        </div>
      </section>

      {/* SOCIAL LINKS AND FOOTER */}

      {/* SOCIAL LINKS AND FOOTER */}
      <footer id="about" className="border-t border-pink-100 bg-white px-6 py-12">
        <div className="mx-auto max-w-7xl">
          <div className="text-center">
            <p className="text-2xl font-black text-slate-800">
              AD<span className="text-emerald-900">Creative</span>PH
            </p>
            <p className="mt-3 text-sm text-slate-500">
              Your Digital Products. Your Business. Your Future.
            </p>
          </div>

          {socialLinks.length > 0 && (
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {socialLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl border border-pink-200 bg-pink-50 px-5 py-3 text-sm font-bold text-emerald-950 transition hover:border-emerald-700 hover:bg-emerald-50"
                >
                  {link.icon ? `${link.icon} ` : ""}{link.title}
                </a>
              ))}
            </div>
          )}

          <div className="mt-10 border-t border-pink-100 pt-8">
            <p className="mb-5 text-center text-sm font-bold text-emerald-950">
              Helpful Links
            </p>

            <nav className="flex flex-wrap justify-center gap-x-6 gap-y-3 text-sm font-semibold text-slate-600">
              <a href="/about" className="transition hover:text-emerald-800">About Us</a>
              <a href="/privacy-policy" className="transition hover:text-emerald-800">Privacy Policy</a>
              <a href="/terms-and-conditions" className="transition hover:text-emerald-800">Terms and Conditions</a>
              <a href="/refund-policy" className="transition hover:text-emerald-800">Refund and Cancellation</a>
              <a href="/faq" className="transition hover:text-emerald-800">FAQ</a>
              <a href="/contact" className="transition hover:text-emerald-800">Contact Support</a>
            </nav>
          </div>

          <p className="mt-10 text-center text-xs text-slate-400">
            © 2026 ADCreativePH. All rights reserved.
          </p>
        </div>
      </footer>
    </main>
  );
}
