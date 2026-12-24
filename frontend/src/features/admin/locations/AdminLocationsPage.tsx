import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronRight,
  Download,
  Loader2,
  MapPin,
  Plus,
  Search,
  Upload,
  XCircle,
} from "lucide-react";
import { AdminLayout } from "@/features/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  fetchAdminSuggestions,
  fetchAreas,
  fetchCities,
  fetchDistricts,
  fetchLocationStats,
  fetchStates,
  importLocationRecords,
  reviewLocationSuggestion,
  updateArea,
  updateCity,
  updateDistrict,
  type CityOrTownItem,
  type DistrictItem,
  type StateOrUTItem,
} from "@/features/locations/locationsApi";
import {
  AddLocationModal,
  type AddLocationEntityType,
} from "@/components/locations/AddLocationModal";

export function AdminLocationsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"hierarchy" | "suggestions" | "import">("hierarchy");
  const [stateSearch, setStateSearch] = useState("");
  const [selectedState, setSelectedState] = useState<StateOrUTItem | null>(null);
  const [selectedDistrict, setSelectedDistrict] = useState<DistrictItem | null>(null);
  const [selectedCity, setSelectedCity] = useState<CityOrTownItem | null>(null);
  const [modalEntity, setModalEntity] = useState<AddLocationEntityType | null>(null);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [suggestionFilter, setSuggestionFilter] = useState<string>("PENDING");
  const [importText, setImportText] = useState("");
  const [importing, setImporting] = useState(false);

  const showBanner = (type: "ok" | "err", text: string) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 5000);
  };

  const { data: stats } = useQuery({
    queryKey: ["admin", "locations", "stats"],
    queryFn: fetchLocationStats,
  });

  const { data: states = [], isLoading: statesLoading } = useQuery({
    queryKey: ["locations", "states", "admin", stateSearch],
    queryFn: () => fetchStates(undefined, stateSearch),
  });

  const { data: districts = [], isLoading: districtsLoading } = useQuery({
    queryKey: ["locations", "districts", selectedState?.id],
    queryFn: () => fetchDistricts(selectedState!.id),
    enabled: Boolean(selectedState?.id),
  });

  const { data: cities = [], isLoading: citiesLoading } = useQuery({
    queryKey: ["locations", "cities", selectedDistrict?.id],
    queryFn: () => fetchCities(selectedDistrict!.id),
    enabled: Boolean(selectedDistrict?.id),
  });

  const { data: areas = [], isLoading: areasLoading } = useQuery({
    queryKey: ["locations", "areas", selectedCity?.id],
    queryFn: () => fetchAreas(selectedCity!.id),
    enabled: Boolean(selectedCity?.id),
  });

  const { data: suggestions = [], isLoading: suggestionsLoading } = useQuery({
    queryKey: ["admin", "locations", "suggestions", suggestionFilter],
    queryFn: () => fetchAdminSuggestions(suggestionFilter),
    enabled: activeTab === "suggestions",
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["admin", "locations"] });
    queryClient.invalidateQueries({ queryKey: ["locations"] });
  };

  const handleReview = async (id: string, action: "APPROVE" | "REJECT") => {
    try {
      await reviewLocationSuggestion(id, action);
      showBanner("ok", `Suggestion ${action === "APPROVE" ? "approved and added to master" : "rejected"}.`);
      refreshAll();
    } catch {
      showBanner("err", "Unable to update suggestion status.");
    }
  };

  const handleToggleDistrict = async (d: DistrictItem) => {
    await updateDistrict(d.id, { is_active: !d.is_active });
    refreshAll();
  };

  const handleToggleCity = async (c: CityOrTownItem) => {
    await updateCity(c.id, { is_active: !c.is_active });
    refreshAll();
  };

  const handleToggleArea = async (areaId: string, current: boolean) => {
    await updateArea(areaId, { is_active: !current });
    refreshAll();
  };

  const handleImport = async () => {
    try {
      const parsed = JSON.parse(importText);
      const records = Array.isArray(parsed) ? parsed : parsed.records;
      if (!Array.isArray(records) || records.length === 0) {
        showBanner("err", "JSON must be a non-empty array of location objects (or { records: [...] }).");
        return;
      }
      setImporting(true);
      const res = await importLocationRecords(records, "Admin JSON Import");
      showBanner(
        "ok",
        `Import complete: +${res.created_districts} districts, +${res.created_cities} cities, +${res.created_areas} areas (${res.skipped} skipped).`
      );
      setImportText("");
      refreshAll();
    } catch {
      showBanner("err", "Invalid JSON format. Please check your input.");
    } finally {
      setImporting(false);
    }
  };

  return (
    <AdminLayout
      title="India Locations Master"
      subtitle="Manage States, Union Territories, Districts, Cities/Towns, Areas & user location suggestions."
      actions={
        <div className="flex gap-2">
          <a
            href="/api/v1/admin/locations/export/?format=csv"
            target="_blank"
            rel="noreferrer"
          >
            <Button variant="outline" size="sm" className="gap-1.5 rounded-sm">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </a>
        </div>
      }
    >
      {banner && (
        <div
          className={`mb-4 border-l-4 px-4 py-3 text-xs font-semibold ${
            banner.type === "ok"
              ? "border-emerald-600 bg-emerald-50 text-emerald-800"
              : "border-rose-600 bg-rose-50 text-rose-800"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Stats Row */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "States", value: stats?.states ?? "—" },
          { label: "Union Territories", value: stats?.union_territories ?? "—" },
          { label: "Districts", value: stats?.districts ?? "—" },
          { label: "Cities / Towns", value: stats?.cities ?? "—" },
          { label: "Areas / Localities", value: stats?.areas ?? "—" },
          { label: "Pending Suggestions", value: stats?.pending_suggestions ?? "—" },
        ].map((kpi) => (
          <Card key={kpi.label} className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {kpi.label}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-[#102B50] tabular-nums">
                {kpi.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <div className="mb-4 flex flex-wrap gap-2 border-b border-[#E5E9F0]">
        {[
          { id: "hierarchy", label: "Hierarchy Browser" },
          { id: "suggestions", label: `Suggestions Queue${stats?.pending_suggestions ? ` (${stats.pending_suggestions})` : ""}` },
          { id: "import", label: "Import Dataset" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`cursor-pointer border-b-2 px-4 py-2 text-xs font-bold transition-colors ${
              activeTab === tab.id
                ? "border-[#102B50] text-[#102B50]"
                : "border-transparent text-slate-500 hover:text-[#102B50]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: HIERARCHY BROWSER */}
      {activeTab === "hierarchy" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {/* Column 1: States & UTs */}
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="p-3">
              <p className="mb-2 text-xs font-bold text-[#102B50]">1. States &amp; UTs</p>
              <div className="relative mb-2">
                <Search className="pointer-events-none absolute left-2 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={stateSearch}
                  onChange={(e) => setStateSearch(e.target.value)}
                  placeholder="Search state/UT..."
                  className="h-8 pl-7 text-xs"
                />
              </div>
              <div className="max-h-96 space-y-1 overflow-y-auto">
                {statesLoading ? (
                  <p className="p-2 text-xs text-slate-500">Loading...</p>
                ) : (
                  states.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedState(s);
                        setSelectedDistrict(null);
                        setSelectedCity(null);
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-sm px-2.5 py-2 text-left text-xs ${
                        selectedState?.id === s.id
                          ? "bg-[#102B50] font-semibold text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span className="truncate">{s.name}</span>
                      <span className="ml-1 flex shrink-0 items-center gap-1">
                        <span
                          className={`rounded-sm px-1 text-[9px] font-bold ${
                            selectedState?.id === s.id
                              ? "bg-[#F5B400] text-[#061329]"
                              : s.location_type === "UNION_TERRITORY"
                                ? "bg-amber-50 text-amber-800"
                                : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {s.location_type === "UNION_TERRITORY" ? "UT" : s.districts_count ?? ""}
                        </span>
                        <ChevronRight className="h-3 w-3 opacity-60" />
                      </span>
                    </button>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Column 2: Districts */}
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold text-[#102B50]">2. Districts</p>
                <button
                  type="button"
                  disabled={!selectedState}
                  onClick={() => setModalEntity("DISTRICT")}
                  className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-semibold text-[#2459A6] disabled:text-slate-300"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>
              {!selectedState ? (
                <p className="py-8 text-center text-xs text-slate-400">Select a State / UT</p>
              ) : districtsLoading ? (
                <p className="p-2 text-xs text-slate-500">Loading districts...</p>
              ) : (
                <div className="max-h-96 space-y-1 overflow-y-auto">
                  {districts.map((d) => (
                    <div
                      key={d.id}
                      className={`flex items-center justify-between rounded-sm px-2 py-1.5 text-xs ${
                        selectedDistrict?.id === d.id
                          ? "bg-[#EFF4FA] font-semibold text-[#102B50] ring-1 ring-[#102B50]/30"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDistrict(d);
                          setSelectedCity(null);
                        }}
                        className="flex-1 cursor-pointer truncate text-left"
                      >
                        {d.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleDistrict(d)}
                        title={d.is_active ? "Deactivate" : "Activate"}
                        className={`ml-1 cursor-pointer rounded-sm px-1.5 py-0.5 text-[9px] font-bold ${
                          d.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {d.is_active ? "ON" : "OFF"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Column 3: Cities / Towns */}
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold text-[#102B50]">3. Cities / Towns</p>
                <button
                  type="button"
                  disabled={!selectedDistrict}
                  onClick={() => setModalEntity("CITY")}
                  className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-semibold text-[#2459A6] disabled:text-slate-300"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>
              {!selectedDistrict ? (
                <p className="py-8 text-center text-xs text-slate-400">Select a District</p>
              ) : citiesLoading ? (
                <p className="p-2 text-xs text-slate-500">Loading cities...</p>
              ) : (
                <div className="max-h-96 space-y-1 overflow-y-auto">
                  {cities.map((c) => (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between rounded-sm px-2 py-1.5 text-xs ${
                        selectedCity?.id === c.id
                          ? "bg-[#EFF4FA] font-semibold text-[#102B50] ring-1 ring-[#102B50]/30"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedCity(c)}
                        className="flex-1 cursor-pointer truncate text-left"
                      >
                        <span>{c.name}</span>
                        {c.default_pin_code && (
                          <span className="ml-1.5 text-[10px] text-slate-400">
                            {c.default_pin_code}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCity(c)}
                        className={`ml-1 cursor-pointer rounded-sm px-1.5 py-0.5 text-[9px] font-bold ${
                          c.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {c.is_active ? "ON" : "OFF"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Column 4: Areas / Localities */}
          <Card className="rounded-sm border-[#E5E9F0] shadow-none">
            <CardContent className="p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-bold text-[#102B50]">4. Areas / Localities</p>
                <button
                  type="button"
                  disabled={!selectedCity}
                  onClick={() => setModalEntity("AREA")}
                  className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-semibold text-[#2459A6] disabled:text-slate-300"
                >
                  <Plus className="h-3 w-3" /> Add
                </button>
              </div>
              {!selectedCity ? (
                <p className="py-8 text-center text-xs text-slate-400">Select a City / Town</p>
              ) : areasLoading ? (
                <p className="p-2 text-xs text-slate-500">Loading areas...</p>
              ) : areas.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No areas added yet. Click &ldquo;+ Add&rdquo; above.
                </p>
              ) : (
                <div className="max-h-96 space-y-1 overflow-y-auto">
                  {areas.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between rounded-sm px-2 py-1.5 text-xs hover:bg-slate-50"
                    >
                      <span className="truncate">
                        {a.name}{" "}
                        {a.pin_code && (
                          <span className="text-[10px] text-slate-400">({a.pin_code})</span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleArea(a.id, a.is_active)}
                        className={`ml-1 cursor-pointer rounded-sm px-1.5 py-0.5 text-[9px] font-bold ${
                          a.is_active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {a.is_active ? "ON" : "OFF"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: SUGGESTIONS QUEUE */}
      {activeTab === "suggestions" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="p-5">
            <div className="mb-4 flex flex-wrap gap-2">
              {["PENDING", "APPROVED", "REJECTED", ""].map((st) => (
                <Button
                  key={st || "ALL"}
                  size="sm"
                  variant={suggestionFilter === st ? "primary" : "outline"}
                  onClick={() => setSuggestionFilter(st)}
                >
                  {st || "All"}
                </Button>
              ))}
            </div>
            {suggestionsLoading ? (
              <p className="text-xs text-slate-500">Loading suggestions...</p>
            ) : suggestions.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No {suggestionFilter.toLowerCase()} location suggestions.
              </p>
            ) : (
              <div className="space-y-2">
                {suggestions.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-[#E5E9F0] p-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-[#C7A35A]" />
                        <span className="font-bold text-[#102B50]">{s.requested_name}</span>
                        <span className="rounded-sm bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                          {s.entity_type}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {[s.city_name, s.district_name, s.state_name].filter(Boolean).join(" • ")}
                        {s.pin_code ? ` • PIN: ${s.pin_code}` : ""}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Submitted by {s.submitted_by_name || s.submitted_by_email || "User"}
                      </p>
                    </div>
                    {s.status === "PENDING" ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleReview(s.id, "APPROVE")}
                          className="gap-1 bg-emerald-700 text-white hover:bg-emerald-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleReview(s.id, "REJECT")}
                          className="gap-1 text-rose-700"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </Button>
                      </div>
                    ) : (
                      <span
                        className={`rounded-sm px-2 py-0.5 text-[10px] font-bold ${
                          s.status === "APPROVED"
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-rose-50 text-rose-800"
                        }`}
                      >
                        {s.status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* TAB 3: IMPORT DATASET */}
      {activeTab === "import" && (
        <Card className="rounded-sm border-[#E5E9F0] shadow-none">
          <CardContent className="space-y-3 p-5">
            <h3 className="text-sm font-bold text-[#102B50]">Import Verified Location Records (JSON)</h3>
            <p className="text-xs text-slate-600">
              Paste a JSON array of records. Existing records are preserved idempotently. Example:
            </p>
            <pre className="overflow-x-auto rounded-sm bg-slate-50 p-3 text-[11px] text-slate-700">
{`[
  { "state": "Telangana", "district": "Rangareddy", "city": "Shamshabad", "city_type": "MUNICIPALITY", "area": "RGIA Campus", "pin_code": "501218" }
]`}
            </pre>
            <Textarea
              rows={7}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste JSON array here..."
              className="font-mono text-xs"
            />
            <Button
              disabled={importing || !importText.trim()}
              onClick={handleImport}
              className="gap-1.5 bg-[#102B50] text-white hover:bg-[#1a3e70]"
            >
              {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              Run Idempotent Import
            </Button>
          </CardContent>
        </Card>
      )}

      {modalEntity && (
        <AddLocationModal
          open={Boolean(modalEntity)}
          entityType={modalEntity}
          canManageDirect
          stateId={selectedState?.id || null}
          stateName={selectedState?.name || ""}
          districtId={selectedDistrict?.id || null}
          districtName={selectedDistrict?.name || ""}
          cityId={selectedCity?.id || null}
          cityName={selectedCity?.name || ""}
          onClose={() => setModalEntity(null)}
          onCreatedDistrict={(d) => {
            showBanner("ok", `District "${d.name}" created.`);
            refreshAll();
          }}
          onCreatedCity={(c) => {
            showBanner("ok", `City / Town "${c.name}" created.`);
            refreshAll();
          }}
          onCreatedArea={(a) => {
            showBanner("ok", `Area / Locality "${a.name}" created.`);
            refreshAll();
          }}
        />
      )}
    </AdminLayout>
  );
}
