import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Navbar from "@/components/layout/Navbar";
import Index from "./pages/Index";
import SavedAnalyses from "./pages/SavedAnalyses";
import LocationSearch from "./pages/LocationSearch";
import LocationDetail from "./pages/LocationDetail";
import Property3DView from "./pages/Property3DView";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Navbar />
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/search" element={<LocationSearch />} />
          <Route path="/location/:rank" element={<LocationDetail />} />
          <Route path="/location/:rank/3d" element={<Property3DView />} />
          <Route path="/saved" element={<SavedAnalyses />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
