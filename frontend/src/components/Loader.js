import React from 'react';

const Loader = () => {
    return (
        <div className="flex justify-center items-center h-screen bg-light-gray-bg dark:bg-slate-950">
            <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-mint-green dark:border-mint-green-400"></div>
        </div>
    );
};

export default Loader;