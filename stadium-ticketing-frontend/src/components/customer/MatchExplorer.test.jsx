// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("../../services/matches.js", () => ({
  getPublishedMatches: vi.fn(),
}));
vi.mock("./StadiumImage.jsx", () => ({
  default: () => <div aria-hidden="true" />,
}));

import { getPublishedMatches } from "../../services/matches.js";
import MatchExplorer from "./MatchExplorer.jsx";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("shows only published scheduled matches and links to the returned match id", async () => {
  getPublishedMatches.mockResolvedValue([
    {
      id: 31,
      title: "Published Derby",
      kickoffAt: "2027-01-15T17:00:00.000Z",
      matchStatus: "SCHEDULED",
      publicationStatus: "PUBLISHED",
    },
    {
      id: 32,
      title: "Draft Fixture",
      kickoffAt: "2027-01-16T17:00:00.000Z",
      matchStatus: "SCHEDULED",
      publicationStatus: "DRAFT",
    },
    {
      id: 33,
      title: "Cancelled Fixture",
      kickoffAt: "2027-01-17T17:00:00.000Z",
      matchStatus: "CANCELLED",
      publicationStatus: "PUBLISHED",
    },
  ]);

  render(<MemoryRouter><MatchExplorer /></MemoryRouter>);

  expect(await screen.findByText("Published Derby")).toBeTruthy();
  expect(screen.queryByText("Draft Fixture")).toBeNull();
  expect(screen.queryByText("Cancelled Fixture")).toBeNull();
  expect(screen.getByRole("link", { name: "Published Derby" }).getAttribute("href"))
    .toBe("/customer/matches/31");
});
