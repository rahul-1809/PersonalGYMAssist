import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AiMessageText } from '../AiMessageText';

describe('AiMessageText', () => {
  it('renders bullet lists cleanly as ul/li', () => {
    const text = 'Here is your plan:\n- Bench Press 3x8\n* Overhead Press 3x10';
    render(<AiMessageText text={text} />);

    expect(screen.getByText('Here is your plan:')).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Bench Press 3x8');
    expect(items[1]).toHaveTextContent('Overhead Press 3x10');
  });

  it('renders bold text as strong elements', () => {
    render(<AiMessageText text="Eat **130g protein** daily." />);
    const strong = screen.getByText('130g protein');
    expect(strong.tagName).toBe('STRONG');
  });

  it('renders raw HTML safely as plain text', () => {
    const { container } = render(<AiMessageText text="Hi <script>alert(1)</script> there" />);
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
  });
});
