import { Component } from 'react';
import { Button, Card, EmptyState } from './ui.jsx';

/** A failure on one screen shows a message instead of a blank app; other screens keep working. */
export class ErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page">
        <Card className="pad-lg" style={{ marginTop: 40 }}>
          <EmptyState icon="CircleAlert" color="var(--orange)" title="Nie udało się wyświetlić tego ekranu" text="Twoje dane są zapisane. Wróć na pulpit albo pobierz kopię zapasową." />
          <div className="row wrap" style={{ justifyContent: 'center', gap: 10 }}>
            <Button onClick={() => { location.hash = '#/'; this.setState({ error: null }); }}>Pulpit</Button>
            <Button variant="gray" onClick={this.props.onExport}>Pobierz kopię</Button>
          </div>
          <p className="t-caption muted" style={{ textAlign: 'center', marginTop: 14 }}>{String(this.state.error?.message || this.state.error)}</p>
        </Card>
      </div>
    );
  }
}
