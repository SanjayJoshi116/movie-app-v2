import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FollowScopeSelect } from "../FollowScopeSelect";
import { FollowedPeopleContext, type FollowedPeopleContextType } from "../../context/FollowedPeopleContext";
import type { FollowedPersonEntry } from "../../api/userApi";

// follow-role-scopes: the picker shows the stored scope, saves a pick, and
// keeps the previous scope on failure.

const mockToast = { showSuccess: jest.fn(), showError: jest.fn() };
jest.mock("../../hooks/useToast", () => ({ useToast: () => mockToast }));

const BRAD: FollowedPersonEntry = {
  id: 1, personId: 287, name: "Brad Pitt", profilePath: null, followedAt: "2026-10-01T10:00:00Z", scope: "all",
};

function renderPicker(state: Partial<FollowedPeopleContextType>) {
  const value = {
    followed: [BRAD], loading: false, error: false, changes: 0,
    retry: () => undefined, reload: () => undefined, request: () => undefined,
    isFollowing: () => true, follow: async () => undefined, unfollow: async () => undefined,
    setScope: jest.fn(async () => undefined),
    ...state,
  } as FollowedPeopleContextType;
  const view = render(
    <FollowedPeopleContext.Provider value={value}>
      <FollowScopeSelect personId={287} label="Brad Pitt" />
    </FollowedPeopleContext.Provider>,
  );
  return { ...view, value };
}

const picker = () => screen.getByRole("combobox", { name: "What counts from Brad Pitt" });

beforeAll(() => {
  window.matchMedia = window.matchMedia ?? ((() => ({
    matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia);
});
beforeEach(() => jest.clearAllMocks());

it("renders nothing for a person not followed", () => {
  renderPicker({ followed: [] });
  expect(screen.queryByRole("combobox")).toBeNull();
});

it("shows the stored scope", () => {
  renderPicker({ followed: [{ ...BRAD, scope: "directing_writing" }] });
  expect(screen.getByText("Directing & writing")).toBeInTheDocument();
});

it.each([["loading", { loading: true }], ["failed", { error: true }]])(
  "is disabled while follow state is %s", (_label, state) => {
    renderPicker(state);
    expect(picker()).toBeDisabled();
  },
);

it("saves a pick and reports it", async () => {
  const { value } = renderPicker({});
  fireEvent.mouseDown(picker());
  fireEvent.click(await screen.findByTitle("Acting only"));
  await act(() => Promise.resolve());
  expect(value.setScope).toHaveBeenCalledWith(287, "acting");
  await waitFor(() => expect(mockToast.showSuccess).toHaveBeenCalledWith("Brad Pitt: Acting only"));
});

it("a failed save reports an error and keeps the previous scope shown", async () => {
  renderPicker({ setScope: jest.fn(async () => { throw new Error("down"); }) });
  fireEvent.mouseDown(picker());
  fireEvent.click(await screen.findByTitle("Acting only"));
  await act(() => Promise.resolve());
  await waitFor(() => expect(mockToast.showError).toHaveBeenCalled());
  expect(screen.getAllByText("Everything").length).toBeGreaterThan(0);
  expect(mockToast.showSuccess).not.toHaveBeenCalled();
});
