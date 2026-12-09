import React from'react';

export default class ErrorBoundary extends React.Component {
 constructor(props) {
 super(props);
 this.state = {hasError: false, error: null, info: null};
}

 static getDerivedStateFromError(error) {
 return {hasError: true, error};
}

 componentDidCatch(error, errorInfo) {
 console.error('[ErrorBoundary]', error, errorInfo);
 this.setState({info: errorInfo.componentStack});
}

 render() {
 if (this.state.hasError) {
 return (
 <div style={{padding: 20, fontFamily:'system-ui, sans-serif', background:'#fff', minHeight:'100vh'}}>
 <h1 style={{color:'#d32f2f', fontSize: 18, marginBottom: 12}}>App Error</h1>
 <pre style={{background:'#f5f5f5', padding: 12, borderRadius: 4, overflow:'auto', fontSize: 13, lineHeight: 1.5, whiteSpace:'pre-wrap', wordBreak:'break-word'}}>
 {this.state.error?.toString()}
 {'\n\n'}
 {this.state.info}
 </pre>
 <button
 onClick={() => window.location.reload()}
 style={{marginTop: 16, padding:'8px 16px', fontSize: 14, cursor:'pointer'}}
 >
 Reload
 </button>
 </div>
);
}
 return this.props.children;
}
}
