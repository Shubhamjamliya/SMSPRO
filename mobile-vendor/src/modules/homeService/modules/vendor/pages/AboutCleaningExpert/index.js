// @native
import { Img, SvgLinearGradient, SvgRoot, SvgStop } from "@/dom/media";
import { Button, Div, H1, H3, H4, Header, Main, P, Span } from "@/dom/elements";
import React, { useState, useEffect } from 'react';
import { useNavigate } from "@/modules/homeService/lib/router";
import { FiArrowLeft, FiGlobe } from "@/dom/react-icons";
import * as FiIcons from "@/dom/react-icons";
import { motion } from "@/dom/motion";
import Logo from "@/modules/homeService/components/common/Logo";
import { configService } from "@/modules/homeService/services/configService";

import { brandName as __hsBrandName } from "@/modules/homeService/lib/brand";

const AboutDoormeets = () => {
  const navigate = useNavigate();

  const [aboutConfig, setAboutConfig] = useState({
    title: `Welcome to ${__hsBrandName()}`,
    subtitle: 'Your trusted partner for premium home and personal care services.',
    happyCustomers: '10K+',
    servicePartners: '500+',
    appRating: '4.8',
    mission: `${__hsBrandName()} is dedicated to revolutionizing how you experience home services. We connect you with top-tier professionals to deliver safe, reliable, and high-quality services right at your doorstep. We believe in making life simpler, one service at a time.`,
    logoUrl: '',
    features: [
      { title: 'Expert Providers', description: 'Verified professionals for all your needs', iconName: 'FiUsers' },
      { title: 'Safe & Secure', description: 'Your safety is our top priority', iconName: 'FiShield' },
      { title: 'On-Time Service', description: 'Punctual delivery at your convenience', iconName: 'FiClock' },
      { title: 'Quality Assured', description: 'Service with 100% satisfaction guarantee', iconName: 'FiAward' }
    ],
    steps: [
      { title: 'Book Details', desc: 'Select service & schedule time', iconName: 'FiSmartphone' },
      { title: 'Get Matched', desc: 'We assign a top-rated pro', iconName: 'FiUsers' },
      { title: 'Relax', desc: 'Enjoy high-quality service', iconName: 'FiSmile' }
    ]
  });

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await configService.getSettings(true);
        const cfg = res?.settings?.aboutPageConfig || res?.aboutPageConfig;
        if (cfg) {
          setAboutConfig(cfg);
        }
      } catch (err) {
        console.error('Failed to load dynamic about page config', err);
      }
    };
    fetchSettings();
  }, []);

  // Container animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: {
        duration: 0.6,
        ease: [0.25, 0.1, 0.25, 1]
      }
    }
  };

  // Gradient Definition for re-use in inline styles
  const doormeetsGradient = 'linear-gradient(135deg, #FF9F45 0%, #FFB86C 100%)';
  // Text cannot be filled with a gradient here: its first colour is used.
  const doormeetsTextGradient = { color: '#FF9F45' };

  const stats = [
    { number: aboutConfig.happyCustomers, label: 'Happy Customers' },
    { number: aboutConfig.servicePartners, label: 'Service Partners' },
    { number: aboutConfig.appRating, label: 'App Rating' },
  ].filter(stat => stat.number);

  const renderDynamicIcon = (iconName, className, styleProps = {}) => {
    // eslint-disable-next-line import/namespace -- the icon name comes from the server
    const IconComponent = FiIcons[iconName];
    if (IconComponent) {
      return <IconComponent className={className} style={styleProps} />;
    }
    return <FiIcons.FiCheckCircle className={className} style={styleProps} />;
  };

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-h-screen bg-gray-50 pb-10"
    >
      {/* SVG Gradient Definition */}
      <SvgRoot width="0" height="0" className="absolute">
        <SvgLinearGradient id="doormeets-about-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <SvgStop offset="0%" stopColor="#FF9F45" />
          <SvgStop offset="50%" stopColor="#FFB86C" />
          <SvgStop offset="100%" stopColor="#FFD8A8" />
        </SvgLinearGradient>
      </SvgRoot>

      {/* Header */}
      <Header className="bg-white/80 backdrop-blur-md shadow-sm fixed top-0 left-0 right-0 z-50 border-b border-gray-100">
        <Div className="px-4 py-4 flex items-center gap-3">
          <Button
            onClick={() => navigate(-1)}
            className="p-2 rounded-full transition-colors active:scale-95 cursor-pointer"
          >
            <FiArrowLeft className="w-5 h-5 text-gray-700" />
          </Button>
          <Span className="text-xl font-semibold" style={doormeetsTextGradient}>About {__hsBrandName()}</Span>
        </Div>
      </Header>
      <Div className="h-[74px]" />

      <Main className="px-5 py-6 space-y-8 max-w-4xl mx-auto">
        {/* Hero Section */}
        <motion.div variants={itemVariants} className="text-center">
          <Div className="relative w-28 h-28 mx-auto mb-6">
            {/* Spinning Border */}
            <Div
              className="absolute inset-[-3px] rounded-full opacity-70"
              style={{
                background: 'conic-gradient(from 0deg, #FF9F45, #FFB86C, #FFD8A8, #FF9F45)',
                animation: 'spin 4s linear infinite',
              }}
            />
            {/* Logo Wrapper */}
            <Div className="absolute inset-0 bg-white rounded-full shadow-lg flex items-center justify-center overflow-hidden border p-0.5 border-gray-100">
              {aboutConfig.logoUrl ? (
                <Img src={aboutConfig.logoUrl} alt="Logo" className="w-full h-full object-cover rounded-full" />
              ) : (
                <Logo className="w-16 h-16 object-contain" />
              )}
            </Div>
          </Div>

          <H1 className="text-3xl font-semibold text-gray-900 mb-2">
            {aboutConfig.title?.includes(`${__hsBrandName()}`) ? (
              <>
                {aboutConfig.title.split(`${__hsBrandName()}`)[0]}
                <Span style={doormeetsTextGradient}>{__hsBrandName()}</Span>
                {aboutConfig.title.split(`${__hsBrandName()}`)[1]}
              </>
            ) : (
              aboutConfig.title || `Welcome to ${__hsBrandName()}`
            )}
          </H1>
          <P className="text-gray-500 max-w-xs mx-auto leading-relaxed text-sm">
            {aboutConfig.subtitle}
          </P>
        </motion.div>

        {/* Stats Row */}
        {stats.length > 0 && (
          <motion.div variants={itemVariants} className="flex justify-between bg-white rounded-2xl p-6 shadow-sm border border-gray-100 divide-x divide-gray-100">
            {stats.map((stat, idx) => (
              <Div key={idx} className="flex-1 text-center px-2">
                <Div className="text-xl font-semibold text-[#FF9F45]">
                  {stat.number}
                </Div>
                <Div className="text-[10px] uppercase tracking-wider text-gray-400 font-medium mt-1">
                  {stat.label}
                </Div>
              </Div>
            ))}
          </motion.div>
        )}

        {/* Mission Statement */}
        <motion.div variants={itemVariants}>
          <Div className="bg-gradient-to-br from-[#FF9F45]/5 to-[#FFB86C]/5 rounded-2xl p-6 border border-[#FF9F45]/10 relative overflow-hidden">
            <Div className="absolute top-0 right-0 p-4 opacity-5">
              <FiGlobe className="w-24 h-24" />
            </Div>
            <H3 className="text-lg font-semibold text-gray-800 mb-3">Our Mission</H3>
            <P className="text-sm text-gray-600 leading-relaxed relative z-10 font-medium">
              {aboutConfig.mission}
            </P>
          </Div>
        </motion.div>

        {/* Why Choose Us Grid */}
        <motion.div variants={itemVariants}>
          <H3 className="text-lg font-semibold text-gray-800 mb-4 px-1">Why Choose {__hsBrandName()}?</H3>
          <Div className="grid grid-cols-2 gap-3">
            {(aboutConfig.features || []).map((feature, index) => (
              <Div
                key={index}
                className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 transition-shadow group"
              >
                <Div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3 transition-transform duration-300"
                  style={{ background: 'linear-gradient(135deg, rgba(255, 159, 69, 0.1), rgba(255, 184, 108, 0.1))' }}>
                  {renderDynamicIcon(feature.iconName, "w-5 h-5", { stroke: 'url(#doormeets-about-gradient)' })}
                </Div>
                <H4 className="text-sm font-semibold text-gray-800 mb-1">{feature.title}</H4>
                <P className="text-xs text-gray-500 leading-relaxed">{feature.description}</P>
              </Div>
            ))}
          </Div>
        </motion.div>

        {/* How It Works */}
        <motion.div variants={itemVariants}>
          <H3 className="text-lg font-semibold text-gray-800 mb-4 px-1">How We Work</H3>
          <Div className="bg-white rounded-2xl p-1 shadow-sm border border-gray-100">
            {(aboutConfig.steps || []).map((step, i) => (
              <Div key={i} className="flex items-center p-4 border-b last:border-0 border-gray-50 relative">
                <Div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 mr-4 shadow-sm text-white font-semibold text-lg relative overflow-hidden">
                  <Div className="absolute inset-0 bg-gradient-to-br from-[#FF9F45] to-[#FFB86C]" />
                  <Span className="relative z-10">{i + 1}</Span>
                </Div>
                <Div>
                  <H4 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                    {step.title}
                    {renderDynamicIcon(step.iconName, "w-3.5 h-3.5 opacity-60")}
                  </H4>
                  <P className="text-xs text-gray-500">{step.desc}</P>
                </Div>
              </Div>
            ))}
          </Div>
        </motion.div>

        {/* Footer Info */}
        <motion.div variants={itemVariants} className="text-center pt-4 border-t border-gray-200">
          <P className="text-xs text-gray-400 mb-1 font-medium">Designed & Developed by</P>
          <Span className="text-sm font-semibold tracking-wide" style={doormeetsTextGradient}>{__hsBrandName()} Team</Span>
          <P className="text-[10px] text-gray-300 mt-4">v7.6.27 • Made with ❤️ in India</P>
        </motion.div>
      </Main>

    </motion.div>
  );
};

export default AboutDoormeets;
