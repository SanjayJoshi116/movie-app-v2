import type React from "react";
import { render, screen } from "@testing-library/react";
import { WatchProviders } from "../WatchProviders";
import type { TMDBProviderRegion } from "../../types";
import { UIContext } from "../../context/UIContext";

// my-services: none saved unless a test says so.
let mockServices: { services: { providerId: number }[] };
jest.mock("../../hooks/useMyServices", () => ({ useMyServices: () => mockServices }));
beforeEach(() => { mockServices = { services: [] }; });

type UIContextValue = NonNullable<React.ContextType<typeof UIContext>>;

// A provider with no search URL of its own falls back to TMDB's region link.
const UNKNOWN_PROVIDER = { provider_id: 999999, provider_name: "Some Service", logo_path: "/s.png" };

const region = (link: string): Record<string, TMDBProviderRegion> => ({
  US: { link, flatrate: [UNKNOWN_PROVIDER] } as TMDBProviderRegion,
});

it("links a provider through TMDB's https link", () => {
  render(<WatchProviders providers={region("https://www.themoviedb.org/movie/550/watch")} title="Fight Club" />);
  expect(screen.getByRole("link", { name: "Some Service" })).toHaveAttribute(
    "href", "https://www.themoviedb.org/movie/550/watch",
  );
});

it("never turns a non-web link into an href (untrusted-content)", () => {
  // eslint-disable-next-line no-script-url
  render(<WatchProviders providers={region("javascript:alert(1)")} title="Fight Club" />);
  expect(screen.getByAltText("Some Service")).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});

// title-details spec: the user's region decides where-to-watch data.
describe("region", () => {
  const svc = (id: number, name: string) => ({ provider_id: id, provider_name: name, logo_path: "/x.png" });
  const providers: Record<string, TMDBProviderRegion> = {
    US: { flatrate: [svc(900001, "US Service")] } as TMDBProviderRegion,
    IN: { flatrate: [svc(900002, "Indian Service")] } as TMDBProviderRegion,
  };

  function renderIn(region: string, data = providers) {
    render(
      <UIContext.Provider value={{ region } as unknown as UIContextValue}>
        <WatchProviders providers={data} title="Fight Club" />
      </UIContext.Provider>,
    );
  }

  it("shows the user's region and names it", () => {
    renderIn("IN");
    expect(screen.getByAltText("Indian Service")).toBeInTheDocument();
    expect(screen.queryByAltText("US Service")).not.toBeInTheDocument();
    expect(screen.getByText("Region: India")).toBeInTheDocument();
  });

  it("falls back to the US, saying so", () => {
    renderIn("DE");
    expect(screen.getByAltText("US Service")).toBeInTheDocument();
    expect(screen.getByText(/Showing United States availability: nothing listed for Germany/)).toBeInTheDocument();
  });

  it("says nothing is available, naming the user's region", () => {
    renderIn("DE", {});
    expect(screen.getByText("Not available to stream, rent or buy in your region (Germany).")).toBeInTheDocument();
  });
});

// my-services: the user's services first and marked, under Streaming and Free only.
describe("my services", () => {
  const svc = (id: number, name: string) => ({ provider_id: id, provider_name: name, logo_path: "/x.png" });
  const renderUS = (us: Partial<TMDBProviderRegion>) =>
    render(<WatchProviders providers={{ US: us as TMDBProviderRegion }} title="Fight Club" />);
  const logos = () => screen.getAllByRole("img", { name: /^[A-Z].* \d$|your service/ }).map((i) => i.getAttribute("alt"));

  it("puts the user's service first and says it's theirs", () => {
    mockServices.services = [{ providerId: 900002 }];
    renderUS({ flatrate: [svc(900001, "Prime 1"), svc(900002, "Netflix 2")] });
    expect(logos()).toEqual(["Netflix 2 (your service)", "Prime 1"]);
    expect(screen.getByText("Your services")).toBeInTheDocument();
  });

  it("marks nothing under Rent and Buy", () => {
    mockServices.services = [{ providerId: 900002 }];
    renderUS({ rent: [svc(900001, "Store 1"), svc(900002, "Store 2")], buy: [svc(900002, "Store 2")] });
    expect(logos()).toEqual(["Store 1", "Store 2", "Store 2"]);
    expect(screen.queryByText("Your services")).toBeNull();
  });

  // Also what it gets while they load or when they can't (the provider's rule).
  it("marks nothing, with no error, without services", () => {
    renderUS({ flatrate: [svc(900001, "Prime 1"), svc(900002, "Netflix 2")] });
    expect(logos()).toEqual(["Prime 1", "Netflix 2"]);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("lists free and free-with-ads services once each under Free", () => {
    renderUS({ free: [svc(900001, "Plex 1")], ads: [svc(900001, "Plex 1"), svc(900002, "Tubi 2")] });
    expect(screen.getByText("Free")).toBeInTheDocument();
    expect(screen.queryByText("Streaming")).toBeNull();
    expect(logos()).toEqual(["Plex 1", "Tubi 2"]);
  });
});
