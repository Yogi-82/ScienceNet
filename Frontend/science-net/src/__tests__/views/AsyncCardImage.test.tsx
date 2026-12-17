import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AsyncCardImage } from "@/src/views/AsyncCardImage";

describe("AsyncCardImage", () => {
  it("shows loading skeleton and hidden opacity initially, then reveals image with opacity-100 after load", () => {
    const { container } = render(
      <AsyncCardImage src="http://127.0.0.1:8000/api/images/stream/1" alt="Mars" />,
    );

    const frame = container.firstChild as HTMLElement;
    expect(frame).toHaveClass("aspect-video", "relative", "bg-[#0B1126]");
    expect(screen.getByTestId("item-card-skeleton")).toBeInTheDocument();

    const img = screen.getByTestId("item-card-image");
    expect(img).toHaveAttribute("src", "http://127.0.0.1:8000/api/images/stream/1");
    expect(img).toHaveAttribute("alt", "Mars");
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img).toHaveAttribute("decoding", "async");
    expect(img).toHaveClass("object-cover", "opacity-0");
    expect(img).not.toHaveClass("opacity-100");

    fireEvent.load(img);
    expect(screen.queryByTestId("item-card-skeleton")).not.toBeInTheDocument();
    expect(img).toHaveClass("object-cover", "opacity-100");
    expect(img).not.toHaveClass("opacity-0");
  });

  it("shows graceful Polish fallback with custom aspectClassName when image fails to load", () => {
    const { container } = render(
      <AsyncCardImage
        src="https://broken.example/img.jpg"
        alt="Broken"
        aspectClassName="h-[280px]"
      />,
    );

    const img = screen.getByTestId("item-card-image");
    fireEvent.error(img);

    expect(screen.queryByTestId("item-card-image")).not.toBeInTheDocument();
    expect(screen.queryByTestId("item-card-skeleton")).not.toBeInTheDocument();
    expect(screen.getByText("Brak podglądu obrazu")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("h-[280px]", "bg-[#0B1126]");
  });

  it("renders fallback immediately with default aspect ratio when src is null", () => {
    const { container } = render(<AsyncCardImage src={null} alt="No Image" />);

    expect(screen.queryByTestId("item-card-image")).not.toBeInTheDocument();
    expect(screen.queryByTestId("item-card-skeleton")).not.toBeInTheDocument();
    expect(screen.getByText("Brak podglądu obrazu")).toBeInTheDocument();
    expect(container.firstChild).toHaveClass("aspect-video", "bg-[#0B1126]");
  });
});
