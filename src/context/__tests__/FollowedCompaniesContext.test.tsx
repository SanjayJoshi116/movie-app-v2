import React from "react";
import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";
import { FollowedCompaniesProvider, type FollowedCompaniesContextType } from "../FollowedCompaniesContext";
import { useFollowedCompanies } from "../../hooks/useFollowedCompanies";
import { AuthContext } from "../AuthContext";
import { getFollowedCompanies, followCompany, unfollowCompany } from "../../api/userApi";
import { CompanyFollowButton } from "../../components/CompanyFollowButton";
import { FollowedStudiosSection } from "../../components/FollowedStudiosSection";
import { TestRouter } from "../../testUtils/TestRouter";

// follow-studios: the provider's rules, the company page's button and the Following page's section.

jest.mock("../../api/userApi", () => ({
  currentSessionGeneration: () => 0,
  isCurrentSession: () => true,
  SessionEndedError: class extends Error {},
  __esModule: true,
  getFollowedCompanies: jest.fn(),
  followCompany: jest.fn(),
  unfollowCompany: jest.fn(),
}));
const mockToast = { showSuccess: jest.fn(), showError: jest.fn(), showInfo: jest.fn(), showUndo: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

const mockGet = getFollowedCompanies as jest.Mock;
const mockFollow = followCompany as jest.Mock;
const mockUnfollow = unfollowCompany as jest.Mock;

const auth = {
  user: { id: 1, username: "u", email: "", first_name: "", last_name: "", is_staff: false, avatar_url: null, email_verified: false },
  isLoading: false,
  isAuthenticated: true,
  login: jest.fn(),
  register: jest.fn(),
  logout: jest.fn(),
  updateProfile: jest.fn(),
  setUserData: jest.fn(),
};

const A24 = { id: 1, companyId: 41077, name: "A24", logoPath: null, followedAt: "2026-10-01T10:00:00Z" };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <AuthContext.Provider value={auth}>
      <TestRouter>
        <FollowedCompaniesProvider>{children}</FollowedCompaniesProvider>
      </TestRouter>
    </AuthContext.Provider>
  );
}

function Consumer({ onValue }: { onValue?: (v: FollowedCompaniesContextType) => void }) {
  const value = useFollowedCompanies();
  onValue?.(value);
  return <div data-testid="names">{value.followed.map((f) => f.name).join(",") || "none"}</div>;
}

// antd's List reads matchMedia, which jsdom doesn't have.
beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue([A24]);
  mockFollow.mockImplementation((companyId: number, name: string) =>
    Promise.resolve({ data: { id: companyId, companyId, name, logoPath: null, followedAt: "2026-10-02T10:00:00Z" } }),
  );
  mockUnfollow.mockResolvedValue({});
});

it("doesn't fetch until a consumer mounts", () => {
  render(<Shell><div>no consumers</div></Shell>);
  expect(mockGet).not.toHaveBeenCalled();
});

it("follows newest first and unfollows, counting each as a change", async () => {
  let v!: FollowedCompaniesContextType;
  render(<Shell><Consumer onValue={(x) => { v = x; }} /></Shell>);
  await waitFor(() => expect(screen.getByTestId("names")).toHaveTextContent("A24"));
  const before = v.changes;
  await act(async () => { await v.follow(10342, "Studio Ghibli", null); });
  expect(screen.getByTestId("names")).toHaveTextContent("Studio Ghibli,A24");
  await act(async () => { await v.unfollow(41077); });
  expect(screen.getByTestId("names")).toHaveTextContent("Studio Ghibli");
  expect(v.changes).toBe(before + 2);
});

it("keeps the list and reports an error when a load fails; retry loads again", async () => {
  mockGet.mockRejectedValueOnce(new Error("offline"));
  let v!: FollowedCompaniesContextType;
  render(<Shell><Consumer onValue={(x) => { v = x; }} /></Shell>);
  await waitFor(() => expect(v.error).toBe(true));
  act(() => v.retry());
  await waitFor(() => expect(screen.getByTestId("names")).toHaveTextContent("A24"));
  expect(v.error).toBe(false);
});

describe("CompanyFollowButton", () => {
  it("is disabled while follows load and when they failed", async () => {
    mockGet.mockReturnValueOnce(new Promise(() => {}));
    render(<Shell><CompanyFollowButton companyId={41077} name="A24" logoPath={null} /></Shell>);
    expect(screen.getByRole("button", { name: "Loading follow status" })).toBeDisabled();
  });

  it("is disabled when the follows failed to load", async () => {
    mockGet.mockRejectedValueOnce(new Error("offline"));
    render(<Shell><CompanyFollowButton companyId={41077} name="A24" logoPath={null} /></Shell>);
    await waitFor(() => expect(screen.getByRole("button", { name: /Follow/ })).toBeDisabled());
  });

  it("shows Following once the server confirms, and unfollows", async () => {
    mockGet.mockResolvedValue([]);
    render(<Shell><CompanyFollowButton companyId={41077} name="A24" logoPath="/a.png" /></Shell>);
    fireEvent.click(await screen.findByRole("button", { name: /Follow$/ }));
    expect(await screen.findByRole("button", { name: /Following/ })).toBeInTheDocument();
    expect(mockFollow).toHaveBeenCalledWith(41077, "A24", "/a.png");
    expect(mockToast.showSuccess).toHaveBeenCalledWith("Following A24");
    fireEvent.click(screen.getByRole("button", { name: /Following/ }));
    expect(await screen.findByRole("button", { name: /Follow$/ })).toBeInTheDocument();
  });

  it("reports a failed follow and keeps Follow", async () => {
    mockGet.mockResolvedValue([]);
    mockFollow.mockRejectedValueOnce(new Error("offline"));
    render(<Shell><CompanyFollowButton companyId={41077} name="A24" logoPath={null} /></Shell>);
    fireEvent.click(await screen.findByRole("button", { name: /Follow$/ }));
    await waitFor(() => expect(mockToast.showError).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: /Follow$/ })).toBeInTheDocument();
  });
});

describe("FollowedStudiosSection", () => {
  it("lists studios linking to their pages, and unfollows", async () => {
    render(<Shell><FollowedStudiosSection /></Shell>);
    expect(await screen.findByRole("link", { name: "A24" })).toHaveAttribute("href", "/company/41077");
    fireEvent.click(screen.getByRole("button", { name: "Unfollow A24" }));
    await waitFor(() => expect(screen.queryByRole("link", { name: "A24" })).not.toBeInTheDocument());
    expect(mockUnfollow).toHaveBeenCalledWith(41077);
  });

  it("shows an error with Retry, not an empty section", async () => {
    mockGet.mockRejectedValueOnce(new Error("offline"));
    render(<Shell><FollowedStudiosSection /></Shell>);
    expect(await screen.findByText("Couldn't load the studios you follow")).toBeInTheDocument();
    expect(screen.queryByText(/No studios yet/)).not.toBeInTheDocument();
  });
});
