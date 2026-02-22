import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ImagePlus, Upload, X } from "lucide-react";
import type { PropertyInput, PropertyType } from "@/types/analysis";

interface Props {
  data: PropertyInput;
  onChange: (data: PropertyInput) => void;
  onNext: () => void;
}

const PROPERTY_TYPES: { value: PropertyType; label: string }[] = [
  { value: "house", label: "House" },
  { value: "flat", label: "Flat" },
  { value: "bungalow", label: "Bungalow" },
  { value: "commercial", label: "Commercial" },
];

export default function StepA({ data, onChange, onNext }: Props) {
  const set = <K extends keyof PropertyInput>(key: K, value: PropertyInput[K]) =>
    onChange({ ...data, [key]: value });

  const handleImages = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files) return;
      Array.from(files).forEach((file) => {
        if (file.size > 5 * 1024 * 1024) return; // 5MB limit
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            set("images", [...data.images, reader.result]);
          }
        };
        reader.readAsDataURL(file);
      });
      e.target.value = "";
    },
    [data.images]
  );

  const handleFloorPlan = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || file.size > 10 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") set("floorPlan", reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }, []);

  const removeImage = (idx: number) => set("images", data.images.filter((_, i) => i !== idx));

  const isValid = data.address.trim().length > 0 && data.postcode.trim().length > 0 && data.guidePrice > 0;

  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-fade-in">
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Property Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="address">Address *</Label>
              <Input id="address" placeholder="42 Victoria Road" value={data.address} onChange={(e) => set("address", e.target.value)} maxLength={200} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="postcode">Postcode *</Label>
              <Input id="postcode" placeholder="SE15 3TL" value={data.postcode} onChange={(e) => set("postcode", e.target.value.toUpperCase())} maxLength={10} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="listingUrl">Listing URL (optional)</Label>
            <Input id="listingUrl" placeholder="https://..." value={data.listingUrl || ""} onChange={(e) => set("listingUrl", e.target.value)} maxLength={500} />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="guidePrice">Guide Price (£) *</Label>
              <Input id="guidePrice" type="number" min={0} step={1000} placeholder="310000" value={data.guidePrice || ""} onChange={(e) => set("guidePrice", Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label>Property Type</Label>
              <Select value={data.propertyType} onValueChange={(v) => set("propertyType", v as PropertyType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROPERTY_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="floorArea">Floor Area m² (optional)</Label>
              <Input id="floorArea" type="number" min={0} placeholder="95" value={data.floorArea ?? ""} onChange={(e) => set("floorArea", e.target.value ? Number(e.target.value) : undefined)} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="beds">Bedrooms</Label>
              <Input id="beds" type="number" min={0} max={20} value={data.bedrooms} onChange={(e) => set("bedrooms", Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="baths">Bathrooms</Label>
              <Input id="baths" type="number" min={0} max={20} value={data.bathrooms} onChange={(e) => set("bathrooms", Number(e.target.value))} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Photos */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Photos</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            {data.images.map((img, i) => (
              <div key={i} className="group relative h-24 w-24 overflow-hidden rounded-md border">
                <img src={img} alt="" className="h-full w-full object-cover" />
                <button onClick={() => removeImage(i)} className="absolute inset-0 flex items-center justify-center bg-foreground/50 opacity-0 transition-opacity group-hover:opacity-100">
                  <X className="h-5 w-5 text-background" />
                </button>
              </div>
            ))}
            <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed text-muted-foreground transition-colors hover:border-primary hover:text-primary">
              <ImagePlus className="h-5 w-5" />
              <span className="text-[10px]">Add</span>
              <input type="file" accept="image/*" multiple className="hidden" onChange={handleImages} />
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Floor plan */}
      <Card>
        <CardHeader>
          <CardTitle className="font-display text-xl">Floor Plan (optional)</CardTitle>
        </CardHeader>
        <CardContent>
          {data.floorPlan ? (
            <div className="relative inline-block">
              <img src={data.floorPlan} alt="Floor plan" className="max-h-48 rounded-md border" />
              <button onClick={() => set("floorPlan", undefined)} className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-8 text-muted-foreground transition-colors hover:border-primary hover:text-primary">
              <Upload className="h-6 w-6" />
              <span className="text-sm">Upload floor plan (image or PDF screenshot)</span>
              <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleFloorPlan} />
            </label>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end pt-2">
        <Button size="lg" disabled={!isValid} onClick={onNext}>
          Continue to Assumptions →
        </Button>
      </div>
    </div>
  );
}
