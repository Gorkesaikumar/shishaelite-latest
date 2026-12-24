import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router-dom";
import { EmployerRegisterPage } from "./EmployerRegisterPage";
import { apiClient } from "@/lib/api/client";

function renderRegisterPage() {
  return render(
    <MemoryRouter initialEntries={["/employer/register"]}>
      <EmployerRegisterPage />
    </MemoryRouter>
  );
}

function fillValidForm() {
  fireEvent.change(screen.getByPlaceholderText(/National Public School/i), {
    target: { value: "Nextora Public School" },
  });
  fireEvent.change(screen.getByPlaceholderText(/Full Name/i), {
    target: { value: "Sai Kumar" },
  });
  fireEvent.change(screen.getByPlaceholderText(/hr@school\.edu\.in/i), {
    target: { value: "principal@nextoracreations.online" },
  });
  fireEvent.change(screen.getByPlaceholderText(/9876543210/i), {
    target: { value: "9876543210" },
  });
  fireEvent.change(screen.getByPlaceholderText(/https:\/\/www\.school\.edu\.in/i), {
    target: { value: "nextoracreations.online" },
  });
  fireEvent.change(screen.getByPlaceholderText(/CBSE \/ Trust Reg\. No\./i), {
    target: { value: "AP25AA1311" },
  });
  fireEvent.change(screen.getByPlaceholderText(/Street \/ Area/i), {
    target: { value: "6-16-268" },
  });
  fireEvent.change(screen.getByPlaceholderText(/Bengaluru/i), {
    target: { value: "Nizamabad" },
  });
  fireEvent.change(screen.getByPlaceholderText(/Karnataka/i), {
    target: { value: "Telangana" },
  });
  fireEvent.change(screen.getByPlaceholderText(/Minimum 8 characters/i), {
    target: { value: "StrongPassword#2026" },
  });
}

describe("EmployerRegisterPage", () => {
  it("validates required fields and invalid website before submission", async () => {
    const postSpy = vi.spyOn(apiClient, "post");
    renderRegisterPage();

    fireEvent.change(screen.getByPlaceholderText(/https:\/\/www\.school\.edu\.in/i), {
      target: { value: "not a valid url" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Register Institution/i }));

    expect(await screen.findByText(/Institution name is required\./i)).toBeInTheDocument();
    expect(screen.getByText(/Please enter a valid website URL\./i)).toBeInTheDocument();
    expect(postSpy).not.toHaveBeenCalled();
    postSpy.mockRestore();
  });

  it("normalizes website, prevents double submit, and shows pending verification screen on success", async () => {
    let resolvePost!: (val: any) => void;
    const postPromise = new Promise((resolve) => {
      resolvePost = resolve;
    });
    const postSpy = vi.spyOn(apiClient, "post").mockReturnValueOnce(postPromise as any);

    renderRegisterPage();
    fillValidForm();

    const submitBtn = screen.getByRole("button", { name: /Register Institution/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Submitting for Verification\.\.\./i })).toBeDisabled();
    });
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenCalledWith(
      "/employers/register/",
      expect.objectContaining({
        institution_name: "Nextora Public School",
        website: "https://nextoracreations.online",
        email: "principal@nextoracreations.online",
      })
    );

    resolvePost({
      data: {
        user: { email: "principal@nextoracreations.online" },
        organisation: { name: "Nextora Public School", verification_status: "PENDING" },
      },
    });

    expect(
      await screen.findByText(/Institution Submitted for Verification/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Status: PENDING Verification/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Go to Employer Login/i })).toHaveAttribute(
      "href",
      "/employer/login"
    );

    postSpy.mockRestore();
  });

  it("maps field-level and duplicate-email errors from the backend without showing 'Request failed.'", async () => {
    const postSpy = vi.spyOn(apiClient, "post").mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          error: true,
          status_code: 400,
          message: "An account with this email already exists.",
          errors: {
            email: ["An account with this email already exists."],
          },
        },
      },
    });

    renderRegisterPage();
    fillValidForm();
    fireEvent.click(screen.getByRole("button", { name: /Register Institution/i }));

    await waitFor(() => {
      expect(
        screen.getAllByText(/An account with this email already exists\./i).length
      ).toBeGreaterThanOrEqual(1);
    });
    expect(screen.queryByText(/^Request failed\.$/i)).not.toBeInTheDocument();

    postSpy.mockRestore();
  });
});
